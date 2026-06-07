"""
自定义场景推荐 API 路由
"""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Dict, Optional
import sys
sys.path.insert(0, '.')

from app.services.custom_scenario_analyzer import (
    CustomScenarioRequest, CustomScenarioAnalyzer
)
from app.services.scenario_recommender import ScenarioRecommenderService

router = APIRouter(prefix="/api/battery", tags=["custom-scenario"])


class CustomRecommendationRequest(BaseModel):
    """自定义推荐请求"""
    scenario_name: str
    description: str
    application_type: str
    temperature_range: str
    cycle_requirements: str
    special_requirements: str
    use_deepseek: bool = False  # 是否使用DeepSeek AI分析


@router.post("/analyze-custom-scenario")
async def analyze_custom_scenario(request: CustomRecommendationRequest):
    """
    分析用户自定义的场景需求，并通过AI推荐权重配置
    
    Args:
        request: 自定义场景信息
        
    Returns:
        分析结果和推荐的权重配置
    """
    try:
        # 创建场景请求对象
        scenario_req = CustomScenarioRequest(**request.dict())
        
        # 使用 DeepSeek 或规则引擎进行分析（尊重 use_deepseek 开关）
        analysis_result = CustomScenarioAnalyzer.analyze_scenario(scenario_req, use_deepseek=request.use_deepseek)
        
        # 验证权重
        if not CustomScenarioAnalyzer.validate_weights(analysis_result):
            analysis_result = CustomScenarioAnalyzer.normalize_weights(analysis_result)
        
        weights = {
            "capacity": analysis_result.get("capacity", 0.20),
            "cycle_life": analysis_result.get("cycle_life", 0.25),
            "rate_performance": analysis_result.get("rate_performance", 0.20),
            "safety": analysis_result.get("safety", 0.25),
            "cost": analysis_result.get("cost", 0.10)
        }

        return {
            "status": "success",
            "scenario_name": request.scenario_name,
            "analysis": analysis_result.get("analysis", ""),
            "weights": weights,
            "weights_used": weights,
            "recommendations": analysis_result.get("recommendations", ""),
            "use_deepseek": request.use_deepseek,
            "analysis_source": analysis_result.get("analysis_source", "rules")
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/recommend-custom-scenario")
async def recommend_custom_scenario(request: CustomRecommendationRequest):
    """
    基于用户自定义的场景需求推荐电池材料组合
    
    Args:
        request: 自定义场景信息
        
    Returns:
        推荐的电池材料组合和分析结果
    """
    try:
        # 首先分析场景并获得权重
        scenario_req = CustomScenarioRequest(**request.dict())
        analysis_result = CustomScenarioAnalyzer.analyze_scenario(scenario_req, use_deepseek=request.use_deepseek)
        
        # 提取权重
        weights = {
            "capacity": analysis_result.get("capacity", 0.20),
            "cycle_life": analysis_result.get("cycle_life", 0.25),
            "rate_performance": analysis_result.get("rate_performance", 0.20),
            "safety": analysis_result.get("safety", 0.25),
            "cost": analysis_result.get("cost", 0.10)
        }
        
        # 验证和归一化权重
        if not CustomScenarioAnalyzer.validate_weights(weights):
            weights = CustomScenarioAnalyzer.normalize_weights(weights)
        
        # 使用这些权重进行推荐
        cathode_scored = []
        for key, material in ScenarioRecommenderService.CATHODE_MATERIALS.items():
            score = ScenarioRecommenderService._calculate_material_score(material, weights)
            cathode_scored.append({
                "key": key,
                "name": material["name"],
                "score": score,
                "metrics": {
                    "capacity": material["theoretical_capacity"],
                    "cycle_life": material["cycle_life"],
                    "rate_performance": material["rate_performance"],
                    "safety_score": material["safety_score"]
                }
            })
        
        # 负极材料推荐
        anode_scored = []
        for key, material in ScenarioRecommenderService.ANODE_MATERIALS.items():
            score = ScenarioRecommenderService._calculate_material_score(material, weights)
            anode_scored.append({
                "key": key,
                "name": material["name"],
                "score": score,
                "metrics": {
                    "capacity": material["theoretical_capacity"],
                    "cycle_life": material["cycle_life"],
                    "rate_performance": material["rate_performance"],
                    "safety_score": material["safety_score"]
                }
            })
        
        # 电解液推荐
        electrolyte_scored = []
        for key, system in ScenarioRecommenderService.ELECTROLYTE_SYSTEMS.items():
            score = ScenarioRecommenderService._calculate_electrolyte_score(system, request.scenario_name, weights)
            electrolyte_scored.append({
                "key": key,
                "name": system["name"],
                "score": score,
                "metrics": {
                    "conductivity": system["conductivity"],
                    "safety_score": system["safety_score"]
                }
            })
        
        # 排序
        cathode_scored.sort(key=lambda x: x["score"], reverse=True)
        anode_scored.sort(key=lambda x: x["score"], reverse=True)
        electrolyte_scored.sort(key=lambda x: x["score"], reverse=True)
        
        return {
            "status": "success",
            "scenario_name": request.scenario_name,
            "analysis": analysis_result.get("analysis", ""),
            "weights_used": weights,
            "recommendations": {
                "cathode": cathode_scored[0] if cathode_scored else None,
                "anode": anode_scored[0] if anode_scored else None,
                "electrolyte": electrolyte_scored[0] if electrolyte_scored else None,
                "overall_score": round(
                    (cathode_scored[0]["score"] + anode_scored[0]["score"] + electrolyte_scored[0]["score"]) / 3,
                    2
                ) if cathode_scored and anode_scored and electrolyte_scored else 0
            },
            "top_alternatives": {
                "cathode": cathode_scored[:3],
                "anode": anode_scored[:3],
                "electrolyte": electrolyte_scored[:3]
            },
            "ai_insights": analysis_result.get("recommendations", "")
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/scenarios-list")
async def get_scenarios_list():
    """
    获取所有预设场景列表
    """
    scenarios = list(ScenarioRecommenderService.SCENARIO_WEIGHTS.keys())
    
    # 为每个场景添加详细信息
    scenarios_detail = []
    for scenario in scenarios:
        weights = ScenarioRecommenderService.SCENARIO_WEIGHTS[scenario]
        scenarios_detail.append({
            "name": scenario,
            "weights": weights,
            "description": _get_scenario_description(scenario)
        })
    
    return {
        "total": len(scenarios_detail),
        "scenarios": scenarios_detail
    }


def _get_scenario_description(scenario: str) -> str:
    """获取场景的描述"""
    descriptions = {
        "AI数据中心": "长期稳定的数据存储和处理，要求超长循环寿命",
        "eVTOL": "电动垂直起降飞行器，对能量密度和倍率性能要求极高",
        "电网调频": "电力系统频率调节，对安全性和可靠性要求高",
        "脉冲功率": "瞬间高功率输出应用，对倍率性能要求最高",
        "地下采矿车": "爆炸性环境作业，安全性是第一位",
        "电动汽车": "乘用车动力电源，要求高容量和中等循环寿命",
        "无人机": "轻量化高能量密度应用，需要高倍率放电",
        "可穿戴设备": "紧贴人体，需要高能量密度且安全性最高",
        "储能电站": "大规模电力存储，要求极长循环寿命",
        "应急电源": "应急备用，需要快速可靠的放电能力",
        "医疗设备": "生命安全应用，安全性和可靠性最重要",
        "轨道交通": "铁路公共运输，长循环和安全性并重",
        "军事应用": "高可靠性和快速响应，成本次要",
        "海洋船舶": "海洋环境恶劣，需要中长期循环",
        "光伏储能": "配套太阳能发电，长循环低倍率应用",
        "备用电源": "重要设施备用电源，长期待命快速启动"
    }
    return descriptions.get(scenario, "")
