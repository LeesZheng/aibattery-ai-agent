"""Deepseek API 集成服务"""
import os
from typing import Dict, Optional
import requests
import json
from ..models import MaterialRequest, RecommendationResponse, PerformanceMetrics


class DeepseekService:
    """使用 Deepseek API 的智能推荐服务"""
    
    def __init__(self):
        # 必须通过环境变量显式配置，避免误用/泄露占位 key
        self.api_key = os.getenv("DEEPSEEK_API_KEY", "")
        self.base_url = os.getenv("DEEPSEEK_BASE_URL", "https://api.deepseek.com/v1")
        self.model = os.getenv("DEEPSEEK_MODEL", "deepseek-chat")
    
    async def get_ai_recommendation(self, request: MaterialRequest) -> RecommendationResponse:
        """使用 Deepseek AI 获取推荐"""
        
        # 构建提示词
        prompt = self._build_prompt(request)
        
        try:
            # 调用 Deepseek API
            response = await self._call_deepseek(prompt)
            
            # 解析响应
            recommendation = self._parse_response(response, request)
            
            return recommendation
            
        except Exception as e:
            print(f"Deepseek API 错误: {str(e)}")
            # 返回默认推荐
            return self._get_fallback_recommendation(request)
    
    def _build_prompt(self, request: MaterialRequest) -> str:
        """构建 AI 提示词"""
        
        prompt = f"""
你是一个电池材料专家。根据以下信息，推荐最合适的电池材料。

应用场景: {request.application_scenario}
极片类型: {request.pole_type}
性能需求: {json.dumps(request.requirements, ensure_ascii=False)}

请从以下可用材料中选择最适合的：

{'正极材料:' if request.pole_type == '正极' else '负极材料:'}
- NCM (镍钴锰酸锂): 容量280mAh/g, 电压3.7V, 循环寿命1000次
- NCA (镍钴铝酸锂): 容量300mAh/g, 电压3.9V, 循环寿命800次  
- LFP (磷酸铁锂): 容量170mAh/g, 电压3.2V, 循环寿命3000次
- 石墨: 容量372mAh/g, 电压0.1V, 循环寿命1500次
- 硅碳复合: 容量800mAh/g, 电压0.3V, 循环寿命800次
- 金属锂: 容量3860mAh/g, 电压0.0V, 循环寿命500次

请返回以下 JSON 格式的推荐结果：
{{
    "material_name": "推荐的材料名称",
    "score": 85,
    "explanation": "为什么选择这个材料的详细说明",
    "theoretical_capacity": 280,
    "voltage": 3.7,
    "cycle_life": 1000,
    "rate_performance": 85,
    "temperature_range": "中温",
    "safety_score": 4.0,
    "confidence": 0.85,
    "alternatives": [
        {{"name": "替代方案1", "score": 80}},
        {{"name": "替代方案2", "score": 75}}
    ]
}}

只返回 JSON，不要有其他文字。
"""
        return prompt
    
    async def _call_deepseek(self, prompt: str) -> str:
        """调用 Deepseek API"""
        
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {self.api_key}"
        }
        
        data = {
            "model": self.model,
            "messages": [
                {
                    "role": "user",
                    "content": prompt
                }
            ],
            "temperature": 0.7,
            "max_tokens": 1000
        }
        
        try:
            # 同步请求（在实际应用中应该使用异步）
            response = requests.post(
                f"{self.base_url}/chat/completions",
                headers=headers,
                json=data,
                timeout=30
            )
            
            if response.status_code == 200:
                result = response.json()
                return result['choices'][0]['message']['content']
            else:
                raise Exception(f"API 错误: {response.status_code}")
                
        except Exception as e:
            raise Exception(f"调用 Deepseek API 失败: {str(e)}")
    
    def _parse_response(self, response: str, request: MaterialRequest) -> RecommendationResponse:
        """解析 AI 响应"""
        
        try:
            # 提取 JSON
            json_str = response.strip()
            if json_str.startswith("```"):
                json_str = json_str.split("```")[1]
                if json_str.startswith("json"):
                    json_str = json_str[4:]
                json_str = json_str.strip()
            
            data = json.loads(json_str)
            
            # 构建推荐对象
            alternatives = []
            if "alternatives" in data:
                for alt in data.get("alternatives", [])[:2]:
                    alternatives.append({
                        "name": alt.get("name", "未知"),
                        "key": alt.get("name", "unknown"),
                        "score": alt.get("score", 0),
                        "metrics": {
                            "capacity": 280,
                            "voltage": 3.7,
                            "cycle_life": 1000,
                            "rate_performance": 85,
                            "temperature_range": "中温",
                            "safety_score": 4.0
                        }
                    })
            
            return RecommendationResponse(
                recommended_materials=[
                    {
                        "name": data.get("material_name", "推荐材料"),
                        "key": data.get("material_name", "material").lower(),
                        "score": data.get("score", 85),
                        "metrics": {
                            "capacity": data.get("theoretical_capacity", 280),
                            "voltage": data.get("voltage", 3.7),
                            "cycle_life": data.get("cycle_life", 1000),
                            "rate_performance": data.get("rate_performance", 85),
                            "temperature_range": data.get("temperature_range", "中温"),
                            "safety_score": data.get("safety_score", 4.0)
                        }
                    }
                ] + alternatives,
                performance_analysis=PerformanceMetrics(
                    theoretical_capacity=data.get("theoretical_capacity", 280),
                    voltage=data.get("voltage", 3.7),
                    cycle_life=data.get("cycle_life", 1000),
                    rate_performance=data.get("rate_performance", 85),
                    temperature_range=data.get("temperature_range", "中温"),
                    safety_score=data.get("safety_score", 4.0)
                ),
                score=data.get("score", 85),
                explanation=data.get("explanation", "AI 推荐说明"),
                confidence=data.get("confidence", 0.85)
            )
            
        except Exception as e:
            print(f"解析响应失败: {str(e)}")
            return self._get_fallback_recommendation(request)
    
    def _get_fallback_recommendation(self, request: MaterialRequest) -> RecommendationResponse:
        """返回默认推荐"""
        
        if request.pole_type == "正极":
            material = "镍钴锰酸锂 (NCM)"
            capacity = 280
            voltage = 3.7
            cycle_life = 1000
            rate = 85
        else:
            material = "石墨"
            capacity = 372
            voltage = 0.1
            cycle_life = 1500
            rate = 75
        
        return RecommendationResponse(
            recommended_materials=[
                {
                    "name": material,
                    "key": material.lower(),
                    "score": 80,
                    "metrics": {
                        "capacity": capacity,
                        "voltage": voltage,
                        "cycle_life": cycle_life,
                        "rate_performance": rate,
                        "temperature_range": "中温",
                        "safety_score": 4.0
                    }
                }
            ],
            performance_analysis=PerformanceMetrics(
                theoretical_capacity=capacity,
                voltage=voltage,
                cycle_life=cycle_life,
                rate_performance=rate,
                temperature_range="中温",
                safety_score=4.0
            ),
            score=80,
            explanation=f"基于 {request.application_scenario} 场景，推荐使用 {material}",
            confidence=0.75
        )
