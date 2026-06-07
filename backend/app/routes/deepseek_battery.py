"""使用 Deepseek AI 的推荐路由"""
from fastapi import APIRouter, HTTPException
from ..models import MaterialRequest, RecommendationResponse
from ..services.deepseek_service import DeepseekService

router = APIRouter(prefix="/api/battery", tags=["battery-ai"])

deepseek_service = DeepseekService()


@router.post("/recommend-ai")
async def recommend_material_ai(request: MaterialRequest) -> RecommendationResponse:
    """
    使用 Deepseek AI 获取电池材料推荐 (增强版)
    
    - **application_scenario**: 应用场景 (AI数据中心/eVTOL/电网调频等)
    - **pole_type**: 极片类型 (正极/负极)
    - **requirements**: 性能需求字典
    """
    try:
        return await deepseek_service.get_ai_recommendation(request)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"AI 推荐失败: {str(e)}")
