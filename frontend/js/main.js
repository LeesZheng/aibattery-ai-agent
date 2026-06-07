/**
 * 电池材料智能推荐平台 - 主应用脚本
 */

// 存储当前推荐结果
let currentRecommendation = null;

document.addEventListener('DOMContentLoaded', async function() {
    console.log('🚀 应用启动');
    
    // 检查后端连接
    const isHealthy = await BatteryAPI.healthCheck();
    if (!isHealthy) {
        showError('⚠️ 无法连接到后端 API。请确保 FastAPI 服务器运行中（http://127.0.0.1:8003）');
        console.error('后端连接失败');
    } else {
        console.log('✅ 后端连接成功');
    }
});

/**
 * 基于场景获取正极+负极+电解液组合推荐
 */
async function getScenarioRecommendation() {
    const scenario = document.getElementById('scenario').value;

    // 验证输入
    if (!scenario) {
        showError('❌ 请选择应用场景');
        return;
    }

    // 显示加载状态
    showLoading(true);

    try {
        console.log(`📊 获取场景推荐: 场景=${scenario}`);
        
        // 调用新的场景推荐 API
        const result = await BatteryAPI.recommendScenario(scenario);
        
        // 隐藏加载状态
        showLoading(false);

        // 存储结果
        currentRecommendation = result;

        // 显示结果
        displayScenarioResults(result, false);
    } catch (error) {
        console.error('❌ 获取推荐失败:', error);
        showLoading(false);
        showError(`❌ 获取推荐失败: ${error.message}`);
    }
}

/**
 * 预设场景推荐（HTML按钮调用的函数名）
 */
async function getPresetScenarioRecommendation() {
    return getScenarioRecommendation();
}

/**
 * 基于场景的 AI 推荐
 */
async function getAIScenarioRecommendation() {
    const scenario = document.getElementById('scenario').value;

    // 验证输入
    if (!scenario) {
        showError('❌ 请选择应用场景');
        return;
    }

    // 显示加载状态
    showLoading(true);

    try {
        console.log(`🤖 获取 AI 场景推荐: 场景=${scenario}`);
        
        // 调用 API
        const result = await BatteryAPI.recommendScenarioAI(scenario);
        
        // 隐藏加载状态
        showLoading(false);

        // 存储结果
        currentRecommendation = result;

        // 显示结果
        displayScenarioResults(result, true);
    } catch (error) {
        console.error('❌ AI 推荐失败:', error);
        showLoading(false);
        showError(`❌ AI 推荐失败: ${error.message}`);
    }
}

/**
 * 显示场景推荐结果（正极、负极、电解液组合）
 */
function displayScenarioResults(result, isAI = false) {
    console.log('displayScenarioResults called with isAI=', isAI, 'has combination_analysis=', 'combination_analysis' in result);
    
    // 显示结果面板
    document.getElementById('resultPanel').style.display = 'block';
    document.getElementById('errorMessage').style.display = 'none';
    // 清空替代方案区域
    const alt = document.getElementById('alternativeList');
    if (alt) alt.innerHTML = '';

    // 显示标题
    const headerText = isAI ? '✨ AI 智能推荐结果' : '📊 推荐结果';
    document.querySelector('.result-panel h2').textContent = headerText;

    // 显示材料组合的AI分析（如果是AI推荐且有数据）
    if (isAI && result.combination_analysis) {
        console.log('Showing combination analysis');
        const analysisPanel = document.getElementById('combinationAnalysisPanel');
        const analysisText = document.getElementById('combinationAnalysisText');
        console.log('analysisPanel:', analysisPanel, 'analysisText:', analysisText);
        if (analysisPanel && analysisText) {
            analysisText.textContent = result.combination_analysis;
            analysisPanel.style.display = 'block';
            console.log('Panel displayed with text length:', result.combination_analysis.length);
        }
    } else {
        console.log('Hiding combination analysis - isAI:', isAI, 'has analysis:', 'combination_analysis' in result);
        // 隐藏组合分析面板如果不是AI推荐
        const analysisPanel = document.getElementById('combinationAnalysisPanel');
        if (analysisPanel) {
            analysisPanel.style.display = 'none';
        }
    }

    // 显示正极推荐
    if (result.cathode) {
        displayMaterialCard(result.cathode, 'cathode');
    }

    // 显示负极推荐
    if (result.anode) {
        displayMaterialCard(result.anode, 'anode');
    }

    // 显示电解液推荐
    if (result.electrolyte) {
        displayElectrolyteCard(result.electrolyte);
    }

    // 滚动到结果
    document.getElementById('resultPanel').scrollIntoView({ behavior: 'smooth' });
}

/**
 * 显示材料卡片（正极/负极）
 */
function displayMaterialCard(material, type) {
    const cardId = type === 'cathode' ? 'cathodeCard' : 'anodeCard';
    const scoreId = type === 'cathode' ? 'cathodeScore' : 'anodeScore';
    const nameId = type === 'cathode' ? 'cathodeName' : 'anodeName';
    const explanationId = type === 'cathode' ? 'cathodeExplanation' : 'anodeExplanation';
    const capacityId = type === 'cathode' ? 'cathodeCapacity' : 'anodeCapacity';
    const voltageId = type === 'cathode' ? 'cathodeVoltage' : 'anodeVoltage';
    const cycleLifeId = type === 'cathode' ? 'cathodeCycleLife' : 'anodeCycleLife';
    const rateId = type === 'cathode' ? 'cathodeRate' : 'anodeRate';

    document.getElementById(scoreId).textContent = Math.round(material.score || 0);
    document.getElementById(nameId).textContent = material.name || '推荐材料';
    
    // 优先显示AI分析（如果有），否则显示普通解释
    const explanation = material.ai_analysis || material.explanation || '该材料综合性能优良';
    document.getElementById(explanationId).textContent = explanation;
    
    document.getElementById(capacityId).textContent = (material.metrics?.capacity || 0).toFixed(0);
    document.getElementById(voltageId).textContent = (material.metrics?.voltage || 0).toFixed(2);
    document.getElementById(cycleLifeId).textContent = (material.metrics?.cycle_life || 0).toLocaleString();
    document.getElementById(rateId).textContent = (material.metrics?.rate_performance || 0).toFixed(0);
}

/**
 * 显示电解液卡片
 */
function displayElectrolyteCard(electrolyte) {
    document.getElementById('electrolyteScore').textContent = Math.round(electrolyte.score || 0);
    document.getElementById('electrolyteName').textContent = electrolyte.name || '推荐电解液';
    // 优先显示AI分析（如果有），否则显示普通解释
    const explanation = electrolyte.ai_analysis || electrolyte.explanation || '该电解液系统与正负极材料完美匹配';
    document.getElementById('electrolyteExplanation').textContent = explanation;
    document.getElementById('conductivity').textContent = (electrolyte.metrics?.conductivity || 0).toFixed(2);
    document.getElementById('electrolyteTemp').textContent = electrolyte.metrics?.temperature_range || '-20~60℃';
    document.getElementById('electrolyteSafety').textContent = (electrolyte.metrics?.safety_score || 3.5).toFixed(1);
    document.getElementById('compatibility').textContent = (electrolyte.metrics?.compatibility || 0).toFixed(0);
}

/**
 * 获取标准推荐（保留用于兼容性）
 */
async function getRecommendation() {
    const scenario = document.getElementById('scenario').value;
    const poleType = document.getElementById('poleType')?.value;

    // 验证输入
    if (!scenario || !poleType) {
        showError('❌ 请选择应用场景');
        return;
    }

    // 显示加载状态
    showLoading(true);

    try {
        console.log(`📊 获取推荐: 场景=${scenario}, 极片=${poleType}`);
        
        // 调用 API
        const result = await BatteryAPI.recommend(scenario, poleType);
        
        // 隐藏加载状态
        showLoading(false);

        // 存储结果
        currentRecommendation = result;

        // 显示结果
        displayResults(result, false);
    } catch (error) {
        console.error('❌ 获取推荐失败:', error);
        showLoading(false);
        showError(`❌ 获取推荐失败: ${error.message}`);
    }
}

/**
 * 获取 AI 智能推荐（保留用于兼容性）
 */
async function getAIRecommendation() {
    const scenario = document.getElementById('scenario').value;
    const poleType = document.getElementById('poleType')?.value;

    // 验证输入
    if (!scenario || !poleType) {
        showError('❌ 请选择应用场景和极片类型');
        return;
    }

    // 显示加载状态
    showLoading(true);

    try {
        console.log(`🤖 获取 AI 推荐: 场景=${scenario}, 极片=${poleType}`);
        
        // 调用 AI 推荐 API
        const result = await BatteryAPI.recommendAI(scenario, poleType);
        
        // 隐藏加载状态
        showLoading(false);

        // 存储结果
        currentRecommendation = result;

        // 显示结果（标记为 AI 推荐）
        displayResults(result, true);
    } catch (error) {
        console.error('❌ AI 推荐失败:', error);
        showLoading(false);
        showError(`❌ AI 推荐失败: ${error.message}`);
    }
}

/**
 * 显示推荐结果
 */
function displayResults(result, isAI = false) {
    // 显示结果面板
    document.getElementById('resultPanel').style.display = 'block';
    document.getElementById('errorMessage').style.display = 'none';

    // 显示标题
    const headerText = isAI ? '✨ AI 智能推荐结果' : '📊 推荐结果';
    document.querySelector('.result-panel h2').textContent = headerText;

    // 显示主推荐
    if (result.recommended_materials && result.recommended_materials.length > 0) {
        const firstMaterial = result.recommended_materials[0];
        document.getElementById('materialName').textContent = firstMaterial.name;
        document.getElementById('scoreDisplay').textContent = Math.round(firstMaterial.score);
        document.getElementById('explanation').textContent = result.explanation || '该材料综合性能优良，推荐使用。';
        document.getElementById('confidenceDisplay').textContent = 
            (result.confidence * 100).toFixed(0) + '%';
    }

    // 显示性能指标
    if (result.performance_analysis) {
        const metrics = result.performance_analysis;
        document.getElementById('capacity').textContent = metrics.theoretical_capacity.toFixed(0);
        document.getElementById('voltage').textContent = metrics.voltage.toFixed(2);
        document.getElementById('cycleLife').textContent = (metrics.cycle_life || 0).toLocaleString();
        document.getElementById('ratePerformance').textContent = (metrics.rate_performance || 0).toFixed(0);
        document.getElementById('tempRange').textContent = metrics.temperature_range || '–20~60°C';
        document.getElementById('safetyScore').textContent = (metrics.safety_score || 3.5).toFixed(1);
    }

    // 显示替代方案
    if (result.recommended_materials) {
        displayAlternatives(result.recommended_materials);
    }

    // 滚动到结果
    document.getElementById('resultPanel').scrollIntoView({ behavior: 'smooth' });
}

/**
 * 显示替代方案
 */
function displayAlternatives(materials) {
    const container = document.getElementById('alternativeList');
    container.innerHTML = '';

    // 跳过第一个 (已在主卡显示)
    materials.slice(1).forEach((material, index) => {
        const div = document.createElement('div');
        div.className = 'alternative-item';
        div.innerHTML = `
            <div class="alt-rank">方案 ${index + 2}</div>
            <div class="alt-info">
                <h4>${material.name}</h4>
                <div class="alt-details">
                    <span class="alt-score">📊 评分: <strong>${Math.round(material.score)}</strong>/100</span>
                </div>
            </div>
        `;
        container.appendChild(div);
    });
}

/**
 * 显示错误信息
 */
function showError(message) {
    const errorDiv = document.getElementById('errorMessage');
    errorDiv.innerHTML = `<span style="margin-right: 10px;">${message}</span><button onclick="this.parentElement.style.display='none'" style="background:none; border:none; color:inherit; cursor:pointer; font-size:1.2rem;">×</button>`;
    errorDiv.style.display = 'flex';
    document.getElementById('resultPanel').style.display = 'none';
}

/**
 * 显示/隐藏加载状态
 */
function showLoading(show) {
    if (show) {
        document.getElementById('loadingSpinner').style.display = 'flex';
        document.getElementById('resultPanel').style.display = 'none';
        document.getElementById('errorMessage').style.display = 'none';
    } else {
        document.getElementById('loadingSpinner').style.display = 'none';
    }
}

/**
 * 重置表单
 */
function resetForm() {
    document.getElementById('scenario').value = '';
    document.getElementById('poleType').value = '';
    document.getElementById('resultPanel').style.display = 'none';
    document.getElementById('errorMessage').style.display = 'none';
    document.querySelector('.input-panel').scrollIntoView({ behavior: 'smooth' });
}

/**
 * 下载报告
 */
function downloadReport() {
    if (!currentRecommendation) {
        showError('❌ 没有推荐结果可下载');
        return;
    }

    const scenario = document.getElementById('scenario').value;
    const poleType = document.getElementById('poleType').value;
    const timestamp = new Date().toLocaleString('zh-CN');

    const report = `
电池材料智能推荐报告
=====================================
生成时间: ${timestamp}
应用场景: ${scenario}
极片类型: ${poleType}

推荐材料:
${currentRecommendation.recommended_materials.map((m, i) => `
${i + 1}. ${m.name}
   评分: ${Math.round(m.score)}/100
`).join('')}

性能指标:
- 理论比容量: ${currentRecommendation.performance_analysis.theoretical_capacity.toFixed(0)} mAh/g
- 工作电压: ${currentRecommendation.performance_analysis.voltage.toFixed(2)} V
- 循环寿命: ${currentRecommendation.performance_analysis.cycle_life} 次
- 倍率性能: ${currentRecommendation.performance_analysis.rate_performance.toFixed(0)}%
- 温度范围: ${currentRecommendation.performance_analysis.temperature_range}
- 安全性评分: ${currentRecommendation.performance_analysis.safety_score.toFixed(1)}/5

推荐说明:
${currentRecommendation.explanation}

置信度: ${(currentRecommendation.confidence * 100).toFixed(0)}%
=====================================
    `;

    // 创建下载链接
    const element = document.createElement('a');
    element.setAttribute('href', 'data:text/plain;charset=utf-8,' + encodeURIComponent(report));
    element.setAttribute('download', `电池材料推荐报告_${Date.now()}.txt`);
    element.style.display = 'none';
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
}

/**
 * 显示使用指南
 */
function showGuide() {
    alert(`
使用指南:

1. 选择应用场景
   - AI 数据中心: 需要长期稳定供电的数据中心
   - eVTOL: 电动垂直起降飞行器，需要高功率密度
   - 电网调频: 电网调频应用，需要快速响应

2. 选择极片类型
   - 正极: 钴酸锂、三元等正极材料
   - 负极: 石墨、硅碳复合等负极材料

3. 获取推荐
   - 基础推荐: 基于算法推荐最优材料
   - AI 智能推荐: 使用深度学习模型分析推荐

4. 查看结果
   - 推荐评分: 材料综合评分
   - 性能指标: 具体的性能参数
   - 替代方案: 其他可选材料
    `);
}

/**
 * 显示关于信息
 */
function showAbout() {
    alert(`
电池材料智能推荐平台 v2.0

一个基于 AI 的电池材料推荐系统，帮助您根据应用场景选择最优的电池材料。

功能特点:
✓ 3 个应用场景支持
✓ 2 种极片类型选择
✓ 6 种材料数据库
✓ 智能推荐引擎
✓ 性能指标分析
✓ AI 深度学习推荐

技术栈:
- 后端: FastAPI + Pydantic
- 前端: HTML5 + CSS3 + Vanilla JavaScript
- AI: Deepseek LLM

快速反馈与支持:
如有问题或建议，请联系开发团队。
    `);
}

