"""FastAPI 主应用文件"""
import sys
import os
from pathlib import Path

# 确保backend目录在sys.path中
backend_dir = Path(__file__).parent
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from app.routes import battery
from app.routes import deepseek_battery
from app.routes import references
from app.routes import custom_scenario

# 创建 FastAPI 应用
app = FastAPI(
    title="电池材料智能推荐平台",
    description="AI驱动的电池材料推荐系统 (集成 Deepseek AI)",
    version="2.0.0"
)

# 添加 CORS 中间件 (允许前端跨域请求)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # 生产环境应该更严格
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 注册 API 路由
app.include_router(battery.router)
app.include_router(deepseek_battery.router)
app.include_router(references.router)
app.include_router(custom_scenario.router)

# 前端文件目录
frontend_path = Path(__file__).parent.parent / "frontend"

# === 前端文件提供路由 ===

@app.get("/")
async def serve_index():
    """提供前端首页"""
    index_file = frontend_path / "index.html"
    if index_file.exists():
        return FileResponse(str(index_file), media_type="text/html", headers={"Cache-Control": "no-store"})
    return {"error": "index.html not found"}

@app.get("/references.html")
async def serve_references():
    """提供参考文献页面"""
    references_file = frontend_path / "references.html"
    if references_file.exists():
        return FileResponse(str(references_file), media_type="text/html", headers={"Cache-Control": "no-store"})
    return {"error": "references.html not found"}

@app.get("/v3")
async def serve_index_v3():
    """提供前端v3页面（新版本，支持更多场景、雷达图、自定义场景）"""
    index_file = frontend_path / "index_v3.html"
    if index_file.exists():
        return FileResponse(str(index_file), media_type="text/html", headers={"Cache-Control": "no-store"})
    return {"error": "index_v3.html not found"}

@app.get("/api-test.html")
async def serve_api_test():
    """提供 API 测试页面"""
    test_file = frontend_path / "api-test.html"
    if test_file.exists():
        return FileResponse(str(test_file), media_type="text/html", headers={"Cache-Control": "no-store"})
    return {"error": "api-test.html not found"}

@app.get("/js/{filename}")
async def serve_js(filename: str):
    """提供 JavaScript 文件"""
    js_file = frontend_path / "js" / filename
    if js_file.exists() and js_file.suffix == ".js":
        return FileResponse(str(js_file), media_type="text/javascript", headers={"Cache-Control": "no-store"})
    return {"error": f"{filename} not found"}, 404

@app.get("/styles/{filename}")
async def serve_css(filename: str):
    """提供 CSS 文件"""
    css_file = frontend_path / "styles" / filename
    if css_file.exists() and css_file.suffix == ".css":
        return FileResponse(str(css_file), media_type="text/css", headers={"Cache-Control": "no-store"})
    return {"error": f"{filename} not found"}, 404

@app.get("/libs/{filename}")
async def serve_libs(filename: str):
    """提供库文件 (Chart.js, html2pdf, xlsx等)"""
    libs_file = frontend_path / "libs" / filename
    if libs_file.exists():
        # 根据文件扩展名设置合适的 media_type
        if libs_file.suffix == ".js":
            return FileResponse(str(libs_file), media_type="text/javascript", headers={"Cache-Control": "no-store"})
        elif libs_file.suffix == ".css":
            return FileResponse(str(libs_file), media_type="text/css", headers={"Cache-Control": "no-store"})
        else:
            return FileResponse(str(libs_file), headers={"Cache-Control": "no-store"})
    return {"error": f"{filename} not found"}, 404

@app.get("/health")
async def health_check():
    """健康检查端点"""
    return {"status": "healthy"}
