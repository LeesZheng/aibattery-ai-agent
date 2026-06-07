"""
测试用例示例
"""
import sys
from pathlib import Path

# 添加 backend 到 Python 路径
sys.path.insert(0, str(Path(__file__).parent.parent / 'backend'))

from app.models import MaterialRequest, RecommendationResponse
from app.services import RecommenderService


def test_get_recommendation():
    """测试推荐功能"""
    request = MaterialRequest(
        application_scenario="AI数据中心",
        pole_type="正极",
        requirements={}
    )
    
    result = RecommenderService.get_recommendation(request)
    
    assert isinstance(result, RecommendationResponse)
    assert result.score > 0
    assert result.confidence > 0
    assert len(result.recommended_materials) > 0


def test_get_materials():
    """测试获取材料列表"""
    materials = RecommenderService.MATERIAL_DATABASE.get("正极", {})
    assert len(materials) > 0
    assert "NCM" in materials


def test_different_scenarios():
    """测试不同应用场景"""
    scenarios = ["AI数据中心", "eVTOL", "电网调频"]
    
    for scenario in scenarios:
        request = MaterialRequest(
            application_scenario=scenario,
            pole_type="正极",
            requirements={}
        )
        result = RecommenderService.get_recommendation(request)
        assert result.score > 0, f"场景 {scenario} 测试失败"


if __name__ == "__main__":
    test_get_recommendation()
    test_get_materials()
    test_different_scenarios()
    print("✅ 所有测试通过!")
