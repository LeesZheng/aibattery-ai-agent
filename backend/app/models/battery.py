"""电池材料相关的数据模型"""
from typing import Optional, Dict, List
from pydantic import BaseModel, Field


class PerformanceMetrics(BaseModel):
    """性能指标"""
    theoretical_capacity: float = Field(..., description="理论比容量 (mAh/g)")
    voltage: float = Field(..., description="工作电压 (V)")
    cycle_life: int = Field(..., description="循环寿命 (次)")
    rate_performance: float = Field(..., description="倍率性能 (%)")
    temperature_range: str = Field(..., description="温度范围")
    safety_score: float = Field(..., description="安全性评分")


class MaterialRequest(BaseModel):
    """材料推荐请求"""
    application_scenario: str = Field(..., description="应用场景: AI数据中心/eVTOL/电网调频等")
    pole_type: str = Field(..., description="极片类型: 正极/负极")
    requirements: Dict[str, float] = Field(default_factory=dict, description="性能需求")
    budget_constraint: Optional[float] = Field(None, description="预算约束")


class RecommendationResponse(BaseModel):
    """推荐结果响应"""
    recommended_materials: List[Dict] = Field(..., description="推荐材料列表")
    performance_analysis: PerformanceMetrics = Field(..., description="性能分析")
    score: float = Field(..., description="综合评分 (0-100)")
    explanation: str = Field(..., description="推荐说明")
    confidence: float = Field(..., description="置信度 (0-1)")
