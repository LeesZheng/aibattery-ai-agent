"""
电池材料推荐服务 - 包含从 Week 1 Database 提取的研究数据
"""
from typing import Dict, List, Optional
from ..models import MaterialRequest, RecommendationResponse, PerformanceMetrics


class RecommenderService:
    """智能推荐引擎 - 包含扩展的材料数据库"""
    
    # === 材料数据库（包含研究调查数据）===
    MATERIAL_DATABASE = {
        "正极": {
            "LCO": {
                "name": "钴酸锂 (LCO)",
                "theoretical_capacity": 140.0,
                "voltage": 4.0,
                "cycle_life": 1000,
                "rate_performance": 90,
                "temperature_range": "中温",
                "safety_score": 2.0,
                "cost": 120
            },
            "NMM": {
                "name": "三元材料 (NMM)",
                "theoretical_capacity": 198.0,
                "voltage": 3.7,
                "cycle_life": 200,
                "rate_performance": 80,
                "temperature_range": "中温",
                "safety_score": 2.5,
                "cost": 100
            },
            "LFP": {
                "name": "磷酸铁锂 (LFP)",
                "theoretical_capacity": 170.0,
                "voltage": 3.4,
                "cycle_life": 3000,
                "rate_performance": 80,
                "temperature_range": "宽温",
                "safety_score": 4.5,
                "cost": 50
            },
            "LRMO": {
                "name": "富锂锰基 (LRMO)",
                "theoretical_capacity": 250.0,
                "voltage": 3.7,
                "cycle_life": 300,
                "rate_performance": 60,
                "temperature_range": "中温",
                "safety_score": 3.5,
                "cost": 90
            }
        },
        "负极": {
            "石墨": {
                "name": "天然/人工石墨",
                "theoretical_capacity": 372,
                "voltage": 0.1,
                "cycle_life": 1500,
                "rate_performance": 75,
                "temperature_range": "-20~60℃",
                "safety_score": 4.0,
                "cost": 30
            },
            "硅碳复合": {
                "name": "硅碳复合负极 (Si-C)",
                "theoretical_capacity": 800,
                "voltage": 0.3,
                "cycle_life": 800,
                "rate_performance": 60,
                "temperature_range": "中温",
                "safety_score": 3.5,
                "cost": 60
            },
            "金属锂": {
                "name": "金属锂负极 (Li Metal)",
                "theoretical_capacity": 3860,
                "voltage": 0.0,
                "cycle_life": 500,
                "rate_performance": 90,
                "temperature_range": "低温",
                "safety_score": 2.0,
                "cost": 150
            }
        }
    }
    
    # === 应用场景权重 ===
    SCENARIO_WEIGHTS = {
        "AI数据中心": {
            "capacity": 0.3,
            "cycle_life": 0.4,       # 优先考虑长循环寿命
            "rate_performance": 0.2,
            "cost": 0.1
        },
        "eVTOL": {
            "capacity": 0.3,
            "cycle_life": 0.2,
            "rate_performance": 0.4,  # 优先考虑高倍率性能
            "cost": 0.1
        },
        "电网调频": {
            "capacity": 0.2,
            "cycle_life": 0.5,        # 优先考虑循环寿命
            "rate_performance": 0.2,
            "cost": 0.1
        }
    }
    
    # 其他场景权重（从应用场景调研提取）
    EXTENDED_SCENARIOS = {
        "AI数据中心（GenAI负载）": {
            "capacity": 0.3,
            "cycle_life": 0.4,
            "rate_performance": 0.2,
            "cost": 0.1
        },
        "eVTOL飞行任务": {
            "capacity": 0.3,
            "cycle_life": 0.2,
            "rate_performance": 0.5,
            "cost": 0.0
        },
        "电网级储能系统": {
            "capacity": 0.4,
            "cycle_life": 0.4,
            "rate_performance": 0.1,
            "cost": 0.1
        }
    }

    @staticmethod
    def get_recommendation(request: MaterialRequest) -> RecommendationResponse:
        """获取推荐材料"""
        materials = RecommenderService.MATERIAL_DATABASE.get(
            request.pole_type, {}
        )
        
        if not materials:
            return RecommendationResponse(
                recommended_materials=[],
                performance_analysis=PerformanceMetrics(
                    theoretical_capacity=0,
                    voltage=0,
                    cycle_life=0,
                    rate_performance=0,
                    temperature_range="未知",
                    safety_score=0
                ),
                score=0,
                explanation="未找到匹配的极片类型",
                confidence=0
            )
        
        # 获取权重配置
        weights = RecommenderService.SCENARIO_WEIGHTS.get(
            request.application_scenario,
            {"capacity": 0.25, "cycle_life": 0.25, "rate_performance": 0.25, "cost": 0.25}
        )
        
        # 如果是扩展场景，使用扩展权重
        if request.application_scenario in RecommenderService.EXTENDED_SCENARIOS:
            weights = RecommenderService.EXTENDED_SCENARIOS[request.application_scenario]
        
        # 计算评分
        scored_materials = []
        for mat_name, mat_data in materials.items():
            score = RecommenderService._calculate_score(mat_data, weights)
            scored_materials.append({
                "name": mat_data["name"],
                "key": mat_name,
                "score": score,
                "metrics": {
                    "capacity": mat_data["theoretical_capacity"],
                    "voltage": mat_data["voltage"],
                    "cycle_life": mat_data["cycle_life"],
                    "rate_performance": mat_data["rate_performance"],
                    "temperature_range": mat_data["temperature_range"],
                    "safety_score": mat_data["safety_score"]
                }
            })
        
        # 按评分排序
        scored_materials.sort(key=lambda x: x["score"], reverse=True)
        best_material = scored_materials[0]
        
        return RecommendationResponse(
            recommended_materials=scored_materials[:3],
            performance_analysis=PerformanceMetrics(
                theoretical_capacity=best_material["metrics"]["capacity"],
                voltage=best_material["metrics"]["voltage"],
                cycle_life=best_material["metrics"]["cycle_life"],
                rate_performance=best_material["metrics"]["rate_performance"],
                temperature_range=best_material["metrics"]["temperature_range"],
                safety_score=best_material["metrics"]["safety_score"]
            ),
            score=best_material["score"],
            explanation=f"推荐使用{best_material['name']}，该材料在{request.application_scenario}应用中综合性能最佳。",
            confidence=0.85
        )
    
    @staticmethod
    def _calculate_score(material: Dict, weights: Dict) -> float:
        """计算综合评分"""
        capacity_score = min(material["theoretical_capacity"] / 3860, 1.0) * 100
        cycle_score = min(material["cycle_life"] / 3000, 1.0) * 100
        rate_score = material["rate_performance"]
        cost_score = max(0, 100 - material["cost"])
        
        score = (
            capacity_score * weights.get("capacity", 0.25) +
            cycle_score * weights.get("cycle_life", 0.25) +
            rate_score * weights.get("rate_performance", 0.25) +
            cost_score * weights.get("cost", 0.25)
        )
        
        return round(score, 2)
        """获取推荐材料"""
        materials = RecommenderService.MATERIAL_DATABASE.get(
            request.pole_type, {}
        )
        
        if not materials:
            return RecommendationResponse(
                recommended_materials=[],
                performance_analysis=PerformanceMetrics(
                    theoretical_capacity=0,
                    voltage=0,
                    cycle_life=0,
                    rate_performance=0,
                    temperature_range="未知",
                    safety_score=0
                ),
                score=0,
                explanation="未找到匹配的极片类型",
                confidence=0
            )
        
        # 计算评分
        weights = RecommenderService.SCENARIO_WEIGHTS.get(
            request.application_scenario,
            {"capacity": 0.25, "cycle_life": 0.25, "rate_performance": 0.25, "cost": 0.25}
        )
        
        scored_materials = []
        for mat_name, mat_data in materials.items():
            score = RecommenderService._calculate_score(mat_data, weights)
            scored_materials.append({
                "name": mat_data["name"],
                "key": mat_name,
                "score": score,
                "metrics": {
                    "capacity": mat_data["theoretical_capacity"],
                    "voltage": mat_data["voltage"],
                    "cycle_life": mat_data["cycle_life"],
                    "rate_performance": mat_data["rate_performance"],
                    "temperature_range": mat_data["temperature_range"],
                    "safety_score": mat_data["safety_score"]
                }
            })
        
        # 按评分排序
        scored_materials.sort(key=lambda x: x["score"], reverse=True)
        best_material = scored_materials[0]
        
        return RecommendationResponse(
            recommended_materials=scored_materials[:3],
            performance_analysis=PerformanceMetrics(
                theoretical_capacity=best_material["metrics"]["capacity"],
                voltage=best_material["metrics"]["voltage"],
                cycle_life=best_material["metrics"]["cycle_life"],
                rate_performance=best_material["metrics"]["rate_performance"],
                temperature_range=best_material["metrics"]["temperature_range"],
                safety_score=best_material["metrics"]["safety_score"]
            ),
            score=best_material["score"],
            explanation=f"推荐使用{best_material['name']}，该材料在{request.application_scenario}应用中综合性能最佳。",
            confidence=0.85
        )
    
    @staticmethod
    def _calculate_score(material: Dict, weights: Dict) -> float:
        """计算综合评分"""
        capacity_score = min(material["theoretical_capacity"] / 3860, 1.0) * 100
        cycle_score = min(material["cycle_life"] / 3000, 1.0) * 100
        rate_score = material["rate_performance"]
        cost_score = max(0, 100 - material["cost"])
        
        score = (
            capacity_score * weights.get("capacity", 0.25) +
            cycle_score * weights.get("cycle_life", 0.25) +
            rate_score * weights.get("rate_performance", 0.25) +
            cost_score * weights.get("cost", 0.25)
        )
        
        return round(score, 2)
