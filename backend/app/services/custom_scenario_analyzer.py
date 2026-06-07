"""
自定义场景分析服务 - 支持用户定义场景需求并通过DeepSeek AI分析
"""
import requests
import json
import os
from typing import Dict, Optional
from pydantic import BaseModel


class CustomScenarioRequest(BaseModel):
    """自定义场景请求"""
    scenario_name: str          # 场景名称
    description: str            # 详细描述
    application_type: str       # 应用类型
    temperature_range: str      # 温度范围
    cycle_requirements: str     # 循环寿命要求
    special_requirements: str   # 特殊要求


class CustomScenarioAnalyzer:
    """自定义场景分析器 - 调用DeepSeek进行智能分析"""
    
    # DeepSeek API配置
    DEEPSEEK_API_KEY = os.getenv("DEEPSEEK_API_KEY", "")
    DEEPSEEK_API_URL = "https://api.deepseek.com/v1/chat/completions"

    @staticmethod
    def analyze_scenario(request: CustomScenarioRequest, use_deepseek: bool = True) -> Dict:
        """统一入口：按开关/密钥可用性选择 DeepSeek 或规则降级，并标注来源。"""
        if not use_deepseek:
            result = CustomScenarioAnalyzer._create_fallback_weights(request)
            result["analysis_source"] = "rules"
            return result

        if not CustomScenarioAnalyzer.DEEPSEEK_API_KEY:
            result = CustomScenarioAnalyzer._create_fallback_weights(request)
            result["analysis_source"] = "rules"
            result["analysis"] = "未配置 DEEPSEEK_API_KEY，已使用规则引擎生成权重配置"
            return result

        result = CustomScenarioAnalyzer.analyze_scenario_with_deepseek(request)
        # analyze_scenario_with_deepseek 内部可能降级，这里补齐来源标识
        if "analysis_source" not in result:
            result["analysis_source"] = "deepseek"
        return result
    
    @staticmethod
    def analyze_scenario_with_deepseek(request: CustomScenarioRequest) -> Dict:
        """
        使用DeepSeek AI分析自定义场景，生成推荐的权重配置
        
        Args:
            request: 用户提供的场景信息
            
        Returns:
            包含推荐权重配置的字典
        """
        
        # 构建分析提示词
        prompt = f"""
        根据以下电池应用场景信息，分析场景特性并推荐最优的权重配置。
        
        场景名称: {request.scenario_name}
        应用类型: {request.application_type}
        详细描述: {request.description}
        温度范围: {request.temperature_range}
        循环寿命要求: {request.cycle_requirements}
        特殊要求: {request.special_requirements}
        
        请分析以下指标的权重（总和必须为1.0，保留两位小数）：
        1. capacity (能量密度/容量) - 重要性 0.0-1.0
        2. cycle_life (循环寿命) - 重要性 0.0-1.0
        3. rate_performance (倍率性能) - 重要性 0.0-1.0
        4. safety (安全性) - 重要性 0.0-1.0
        5. cost (成本) - 重要性 0.0-1.0
        
        请以JSON格式返回，包含：
        {{
            "analysis": "场景分析说明",
            "capacity": 0.xx,
            "cycle_life": 0.xx,
            "rate_performance": 0.xx,
            "safety": 0.xx,
            "cost": 0.xx,
            "recommendations": "针对这个场景的具体材料推荐建议"
        }}
        """
        
        try:
            # 调用DeepSeek API
            headers = {
                "Authorization": f"Bearer {CustomScenarioAnalyzer.DEEPSEEK_API_KEY}",
                "Content-Type": "application/json"
            }
            
            payload = {
                "model": "deepseek-chat",
                "messages": [
                    {
                        "role": "system",
                        "content": "你是一位电池材料工程专家，专门分析不同应用场景对电池性能的需求。"
                    },
                    {
                        "role": "user",
                        "content": prompt
                    }
                ],
                "temperature": 0.7,
                "top_p": 0.95,
                "response_format": {"type": "json_object"}
            }
            
            response = requests.post(
                CustomScenarioAnalyzer.DEEPSEEK_API_URL,
                headers=headers,
                json=payload,
                timeout=30
            )
            
            if response.status_code != 200:
                result = CustomScenarioAnalyzer._create_fallback_weights(request)
                result["analysis_source"] = "rules"
                result["analysis"] = "DeepSeek API 调用失败（HTTP非200），已使用规则引擎生成权重配置"
                return result
            
            data = response.json()
            content = data.get("choices", [{}])[0].get("message", {}).get("content", "{}")
            
            # 解析返回的JSON
            result = json.loads(content)
            result["analysis_source"] = "deepseek"
            return result
            
        except Exception as e:
            print(f"DeepSeek API调用失败: {e}")
            # 返回基于规则的权重作为降级方案
            result = CustomScenarioAnalyzer._create_fallback_weights(request)
            result["analysis_source"] = "rules"
            result["analysis"] = "DeepSeek API 异常，已使用规则引擎生成权重配置"
            return result
    
    @staticmethod
    def _create_fallback_weights(request: CustomScenarioRequest) -> Dict:
        """
        当DeepSeek API不可用时，基于规则推断权重配置
        """
        weights = {
            "capacity": 0.20,
            "cycle_life": 0.25,
            "rate_performance": 0.20,
            "safety": 0.25,
            "cost": 0.10
        }
        
        # 根据关键词调整权重
        desc_lower = (request.description + request.special_requirements).lower()
        
        # 容量优先的应用
        if any(word in desc_lower for word in ["续航", "里程", "飞行", "无人机", "可穿戴", "能量密度"]):
            weights["capacity"] = 0.40
            weights["cycle_life"] = 0.15
        
        # 循环寿命优先的应用
        if any(word in desc_lower for word in ["长期", "储能", "轨道", "电网", "稳定"]):
            weights["cycle_life"] = 0.50
            weights["capacity"] = 0.15
        
        # 倍率优先的应用
        if any(word in desc_lower for word in ["高倍率", "快速", "脉冲", "瞬间", "爬升"]):
            weights["rate_performance"] = 0.50
            weights["cycle_life"] = 0.05
        
        # 安全优先的应用
        if any(word in desc_lower for word in ["安全", "爆炸", "医疗", "人体", "公共", "高风险"]):
            weights["safety"] = 0.50
            weights["capacity"] = 0.15
        
        # 成本优先的应用
        if any(word in desc_lower for word in ["成本", "便宜", "低成本", "经济"]):
            weights["cost"] = 0.25
            weights["safety"] = 0.15
        
        # 重新归一化权重
        total = sum(weights.values())
        weights = {k: round(v / total, 2) for k, v in weights.items()}
        
        return {
            "analysis": "基于关键字分析自动生成的权重配置",
            **weights,
            "recommendations": "建议根据实际应用需求调整这些权重参数"
        }
    
    @staticmethod
    def validate_weights(weights: Dict) -> bool:
        """验证权重配置是否有效"""
        required_keys = {"capacity", "cycle_life", "rate_performance", "safety", "cost"}
        
        # 检查必需的键
        if not required_keys.issubset(weights.keys()):
            return False
        
        # 检查权重和是否为1.0（允许0.01的浮点误差）
        total = sum(weights[key] for key in required_keys)
        return 0.99 <= total <= 1.01
    
    @staticmethod
    def normalize_weights(weights: Dict) -> Dict:
        """归一化权重使其和为1.0"""
        required_keys = {"capacity", "cycle_life", "rate_performance", "safety", "cost"}
        values = [weights.get(key, 0) for key in required_keys]
        total = sum(values)
        
        if total == 0:
            return {key: 0.20 for key in required_keys}
        
        return {key: round(weights.get(key, 0) / total, 2) for key in required_keys}
