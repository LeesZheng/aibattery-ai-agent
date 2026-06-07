"""
参考文献 API 路由
"""
from fastapi import APIRouter
from app.services.references import ReferencesService

router = APIRouter(prefix="/api", tags=["References"])


@router.get("/references")
async def get_all_references():
    """获取所有参考文献"""
    return ReferencesService.get_all_references()


@router.get("/references/category/{category}")
async def get_references_by_category(category: str):
    """按分类获取参考文献"""
    valid_categories = ["cathode", "anode", "electrolyte", "application"]
    if category not in valid_categories:
        return {"error": f"Invalid category. Valid options: {', '.join(valid_categories)}"}, 400
    
    references = ReferencesService.get_references_by_category(category)
    return {
        "category": category,
        "count": len(references),
        "references": references
    }


@router.get("/references/search")
async def search_references(q: str = ""):
    """搜索参考文献"""
    if not q:
        return {"error": "Search query required"}, 400
    
    references = ReferencesService.search_references(q)
    return {
        "query": q,
        "count": len(references),
        "references": references
    }
