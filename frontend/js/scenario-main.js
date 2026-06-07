/**
 * 场景推荐主逻辑 v3.0
 * 支持预设场景、自定义场景、权重可视化、AI分析
 */

// 后端API基址配置（避免与 api.js 的全局 API_BASE_URL 冲突）
// 说明：api.js 里已经定义了 const API_BASE_URL。重复声明会导致本文件直接加载失败。
const SCENARIO_API_BASE_URL = (typeof API_BASE_URL !== 'undefined')
    ? API_BASE_URL
    : (window.location.protocol === 'file:' ? 'http://127.0.0.1:8000/api' : window.location.origin + '/api');

let selectedScenario = null;
let currentAnalysis = null;
let radarChartManager = null;
let allScenarios = [];
let comparisonSelectedScenarioNames = [];
let customWeights = null;
let librariesLoaded = {
    html2pdf: false,
    xlsx: false
};

const CUSTOM_SCENARIO_TYPE_SUGGESTIONS = [
    '动力电源',
    '高功率脉冲电源',
    '储能系统',
    '备用电源/UPS',
    '航空航天电源',
    '工业设备电源',
    '便携式设备电源',
    '医疗设备电源'
];

function getPresetScenarioAutofillTemplate(presetName) {
    const name = String(presetName || '');

    if (name.includes('AI数据中心')) {
        return {
            type: '数据中心备用电源/UPS',
            temperature: '15℃ ~ 35℃',
            cycle: '>5000次循环',
            description: '数据中心长时稳定供电/削峰填谷/应急备电，强调高可靠性、长循环寿命与安全。'
        };
    }
    if (name.includes('eVTOL')) {
        return {
            type: '电动垂直起降飞行器动力电源',
            temperature: '-40℃ ~ 60℃',
            cycle: '>500次循环',
            description: 'eVTOL飞行任务，强调高能量密度与高倍率功率输出，同时需要宽温可靠性与安全冗余。'
        };
    }
    if (name.includes('无人机')) {
        return {
            type: '无人机动力电源',
            temperature: '-20℃ ~ 60℃',
            cycle: '>300次循环',
            description: '无人机飞行任务，强调轻量化与高能量密度，起降/悬停阶段需要一定倍率放电能力。'
        };
    }
    if (name.includes('电网调频')) {
        return {
            type: '电网调频储能系统',
            temperature: '-10℃ ~ 45℃',
            cycle: '>8000次循环',
            description: '电网频率调节，强调高安全性、长循环寿命与系统可靠性，倍率性能中等偏高。'
        };
    }
    if (name.includes('储能电站') || name.includes('光伏')) {
        return {
            type: '固定式储能系统',
            temperature: '-10℃ ~ 45℃',
            cycle: '>10000次循环',
            description: '固定式储能应用（削峰填谷/光伏配储），强调超长循环寿命、安全与成本。'
        };
    }

    return {
        type: '',
        temperature: '',
        cycle: '',
        description: ''
    };
}

function getScenarioIcon(scenarioName) {
    const name = String(scenarioName || '');

    if (name.includes('AI数据中心')) return '🖥️';
    // 优先匹配“无人机”，避免场景名称同时包含 eVTOL 等关键词时误判
    if (name.includes('无人机')) return '🚁';
    if (name.includes('eVTOL')) return '🛩️';
    if (name.includes('电网调频')) return '⚡';
    if (name.includes('脉冲功率')) return '🔋';
    if (name.includes('地下采矿车')) return '⛏️';
    if (name.includes('电动汽车')) return '🚗';
    if (name.includes('可穿戴')) return '⌚';
    if (name.includes('储能电站')) return '🏭';
    if (name.includes('应急电源')) return '🆘';
    if (name.includes('医疗设备')) return '🏥';
    if (name.includes('轨道交通')) return '🚆';
    if (name.includes('军事')) return '🛡️';
    if (name.includes('海洋') || name.includes('船舶')) return '🚢';
    if (name.includes('光伏')) return '☀️';
    if (name.includes('备用电源')) return '🔌';

    return '📍';
}

// 初始化应用
document.addEventListener('DOMContentLoaded', async () => {
    try {
        await initializeApp();
    } catch (error) {
        console.error('App init failed:', error);
        const grid = document.getElementById('scenarioGrid');
        if (grid) {
            const message = error && error.message ? error.message : String(error);
            grid.innerHTML = `<p style="color: red; padding: 20px;">Init failed: ${message}</p>`;
        }
    }
});

async function initializeApp() {
    console.log('App initializing...');
    console.log('SCENARIO_API_BASE_URL:', SCENARIO_API_BASE_URL);

    const grid = document.getElementById('scenarioGrid');
    if (grid) {
        grid.innerHTML = '<p style="color: #666; text-align: center; padding: 20px;">正在加载预设场景...</p>';
    }
    
    // 检测外部库加载状态
    checkLibrariesLoaded();
    
    // 加载所有预设场景
    console.log('Loading scenarios...');
    await loadScenariosList();
    console.log('Scenarios loaded:', allScenarios.length);

    // 先渲染场景选择器（即使雷达图模块异常，也不影响基础交互）
    generateScenarioGrid();

    // 自定义场景输入：搜索联想
    setupCustomScenarioAutocomplete();

    // 初始化雷达图管理器（容错处理）
    try {
        if (typeof RadarChartManager !== 'undefined') {
            radarChartManager = new RadarChartManager('weightRadarChart');
            console.log('Radar chart initialized');
        } else {
            console.warn('RadarChartManager not available');
        }
    } catch (error) {
        console.error('Radar chart init failed:', error);
        radarChartManager = null;
    }
}

function normalizeForSearch(text) {
    return String(text || '').trim().toLowerCase();
}

function renderAutocompleteList(container, items, activeIndex) {
    if (!container) return;

    if (!items || items.length === 0) {
        container.style.display = 'none';
        container.innerHTML = '';
        return;
    }

    container.innerHTML = items
        .map((item, idx) => {
            const activeClass = idx === activeIndex ? ' active' : '';
            const main = String(item.main || '');
            const sub = String(item.sub || '');
            return `
                <div class="autocomplete-item${activeClass}" role="option" data-index="${idx}">
                    <div class="autocomplete-main">${escapeHtml(main)}</div>
                    <div class="autocomplete-sub">${escapeHtml(sub)}</div>
                </div>
            `;
        })
        .join('');

    container.style.display = 'block';
}

function escapeHtml(value) {
    return String(value)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
}

function setupCustomScenarioAutocomplete() {
    const nameInput = document.getElementById('customScenarioName');
    const nameBox = document.getElementById('customScenarioNameAutocomplete');
    const typeInput = document.getElementById('customScenarioType');
    const typeBox = document.getElementById('customScenarioTypeAutocomplete');

    if (!nameInput || !nameBox || !typeInput || !typeBox) {
        return;
    }

    let nameActiveIndex = -1;
    let nameSuggestions = [];
    let typeActiveIndex = -1;
    let typeSuggestions = [];

    const buildPresetScenarioSuggestions = (query) => {
        const q = normalizeForSearch(query);
        return (allScenarios || [])
            .map(s => ({
                kind: 'preset',
                main: s?.name || '',
                sub: s?.description
                    ? ('预设场景 · ' + String(s.description).slice(0, 14) + (String(s.description).length > 14 ? '…' : ''))
                    : '预设场景',
                preset: s
            }))
            .filter(x => !q || normalizeForSearch(x.main).includes(q));
    };

    const buildTypeValueSuggestions = (query) => {
        const q = normalizeForSearch(query);
        return CUSTOM_SCENARIO_TYPE_SUGGESTIONS
            .map(t => ({ kind: 'type', main: t, sub: '应用类型' }))
            .filter(x => !q || normalizeForSearch(x.main).includes(q));
    };

    // “应用类型”输入框：仅显示应用类型建议（不混入预设场景/示例）
    const buildTypeOnlySuggestions = (query) => {
        return buildTypeValueSuggestions(query);
    };

    const buildExampleNameSuggestions = (query) => {
        const q = normalizeForSearch(query);
        const examples = [
            { kind: 'example', main: '航空航天应用', sub: '示例' },
            { kind: 'example', main: '深海探测设备', sub: '示例' },
            { kind: 'example', main: '高寒地区户外设备', sub: '示例' },
            { kind: 'example', main: '高温工业环境', sub: '示例' }
        ];
        return examples.filter(x => !q || normalizeForSearch(x.main).includes(q));
    };

    const buildCombinedSuggestions = (query) => {
        const presets = buildPresetScenarioSuggestions(query);
        const types = buildTypeValueSuggestions(query);
        const examples = buildExampleNameSuggestions(query);

        // 去重（main 文本相同则保留更“具体”的）
        const merged = [];
        const seen = new Set();
        for (const item of [...presets, ...types, ...examples]) {
            const key = normalizeForSearch(item.main);
            if (!key || seen.has(key)) continue;
            seen.add(key);
            merged.push(item);
        }
        // 不限制数量：由下拉框自身的 max-height + 滚动承载
        return merged;
    };

    const applyPresetTemplateToForm = (presetName) => {
        const template = getPresetScenarioAutofillTemplate(presetName);
        if (template.type && !typeInput.value) typeInput.value = template.type;

        const tempInput = document.getElementById('customTemperature');
        const cycleInput = document.getElementById('customCycle');
        const descInput = document.getElementById('customDescription');
        if (tempInput && template.temperature && !tempInput.value) tempInput.value = template.temperature;
        if (cycleInput && template.cycle && !cycleInput.value) cycleInput.value = template.cycle;
        if (descInput && template.description) {
            if (!descInput.value || descInput.value.trim().length < 5) {
                descInput.value = template.description + '\n\n（可补充：负载功率/续航/充电策略/安全约束/成本范围等）';
            }
        }
    };

    const applyNameSelection = (item) => {
        if (!item) return;

        if (item.kind === 'preset' && item.preset && item.preset.name) {
            nameInput.value = item.preset.name;
            applyPresetTemplateToForm(item.preset.name);
        } else if (item.kind === 'type') {
            // 在“场景名称”框里选择了“应用类型”：把类型填到类型框，同时给名称补一个默认
            typeInput.value = item.main || '';
            const current = String(nameInput.value || '').trim();
            if (!current || normalizeForSearch(current) === normalizeForSearch(item.main)) {
                nameInput.value = (item.main || '') + '应用';
            }
        } else {
            nameInput.value = item.main || '';
        }

        nameBox.style.display = 'none';
        nameBox.innerHTML = '';
        nameActiveIndex = -1;
    };

    const applyTypeSelection = (item) => {
        if (!item) return;

        if (item.kind === 'preset' && item.preset && item.preset.name) {
            // 在“应用类型”框里选择了“预设场景”：把名称与模板一并补齐
            nameInput.value = item.preset.name;
            typeInput.value = '';
            applyPresetTemplateToForm(item.preset.name);
        } else if (item.kind === 'type') {
            typeInput.value = item.main || '';
            const currentName = String(nameInput.value || '').trim();
            if (!currentName) {
                nameInput.value = (item.main || '') + '应用';
            }
        } else {
            // 示例/名称类：默认把它当“名称”填入，并补一个通用类型
            nameInput.value = item.main || '';
            if (!typeInput.value) typeInput.value = '动力电源';
        }

        typeBox.style.display = 'none';
        typeBox.innerHTML = '';
        typeActiveIndex = -1;
    };

    const hideIfClickOutside = (event) => {
        const target = event.target;
        if (target && !nameBox.contains(target) && target !== nameInput) {
            nameBox.style.display = 'none';
        }
        if (target && !typeBox.contains(target) && target !== typeInput) {
            typeBox.style.display = 'none';
        }
    };

    document.addEventListener('click', hideIfClickOutside);

    nameInput.addEventListener('focus', () => {
        nameSuggestions = buildCombinedSuggestions(nameInput.value);
        nameActiveIndex = -1;
        renderAutocompleteList(nameBox, nameSuggestions, nameActiveIndex);
    });

    nameInput.addEventListener('input', () => {
        const value = nameInput.value;
        nameSuggestions = buildCombinedSuggestions(value);
        nameActiveIndex = -1;
        renderAutocompleteList(nameBox, nameSuggestions, nameActiveIndex);
    });

    nameInput.addEventListener('keydown', (e) => {
        if (nameBox.style.display !== 'block') return;
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            nameActiveIndex = Math.min(nameActiveIndex + 1, nameSuggestions.length - 1);
            renderAutocompleteList(nameBox, nameSuggestions, nameActiveIndex);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            nameActiveIndex = Math.max(nameActiveIndex - 1, 0);
            renderAutocompleteList(nameBox, nameSuggestions, nameActiveIndex);
        } else if (e.key === 'Enter') {
            if (nameActiveIndex >= 0 && nameSuggestions[nameActiveIndex]) {
                e.preventDefault();
                applyNameSelection(nameSuggestions[nameActiveIndex]);
            }
        } else if (e.key === 'Escape') {
            nameBox.style.display = 'none';
        }
    });

    nameBox.addEventListener('mousedown', (e) => {
        const itemEl = e.target?.closest?.('.autocomplete-item');
        const index = itemEl ? Number(itemEl.getAttribute('data-index')) : -1;
        if (index >= 0 && nameSuggestions[index]) {
            e.preventDefault();
            applyNameSelection(nameSuggestions[index]);
        }
    });

    typeInput.addEventListener('focus', () => {
        typeSuggestions = buildTypeOnlySuggestions(typeInput.value);
        typeActiveIndex = -1;
        renderAutocompleteList(typeBox, typeSuggestions, typeActiveIndex);
    });

    typeInput.addEventListener('input', () => {
        typeSuggestions = buildTypeOnlySuggestions(typeInput.value);
        typeActiveIndex = -1;
        renderAutocompleteList(typeBox, typeSuggestions, typeActiveIndex);
    });

    typeInput.addEventListener('keydown', (e) => {
        if (typeBox.style.display !== 'block') return;
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            typeActiveIndex = Math.min(typeActiveIndex + 1, typeSuggestions.length - 1);
            renderAutocompleteList(typeBox, typeSuggestions, typeActiveIndex);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            typeActiveIndex = Math.max(typeActiveIndex - 1, 0);
            renderAutocompleteList(typeBox, typeSuggestions, typeActiveIndex);
        } else if (e.key === 'Enter') {
            if (typeActiveIndex >= 0 && typeSuggestions[typeActiveIndex]) {
                e.preventDefault();
                applyTypeSelection(typeSuggestions[typeActiveIndex]);
            }
        } else if (e.key === 'Escape') {
            typeBox.style.display = 'none';
        }
    });

    typeBox.addEventListener('mousedown', (e) => {
        const itemEl = e.target?.closest?.('.autocomplete-item');
        const index = itemEl ? Number(itemEl.getAttribute('data-index')) : -1;
        if (index >= 0 && typeSuggestions[index]) {
            e.preventDefault();
            applyTypeSelection(typeSuggestions[index]);
        }
    });
}

/**
 * 检测外部库是否加载成功
 */
function checkLibrariesLoaded() {
    librariesLoaded.html2pdf = typeof html2pdf !== 'undefined';
    librariesLoaded.xlsx = typeof XLSX !== 'undefined';
    
    if (!librariesLoaded.html2pdf) {
        console.warn('WARNING: html2pdf library not loaded');
    }
    if (!librariesLoaded.xlsx) {
        console.warn('WARNING: XLSX library not loaded');
    }
}

/**
 * 从后端加载所有场景列表
 */
async function loadScenariosList() {
    try {
        const url = `${SCENARIO_API_BASE_URL}/battery/scenarios-list`;
        console.log('Requesting:', url);
        const response = await fetch(url);
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        
        const data = await response.json();
        allScenarios = data.scenarios || [];
        console.log('Scenarios loaded:', allScenarios.length);
        return allScenarios;
    } catch (error) {
        console.error('Load failed:', error);
        console.error('Error details:', error.message);
        allScenarios = [];
        // 显示错误提示
        const grid = document.getElementById('scenarioGrid');
        if (grid) {
            grid.innerHTML = `<p style="color: red; padding: 20px;">Load failed: ${error.message}</p>`;
        }
    }
}

/**
 * 生成场景选择芯片网格
 */
function generateScenarioGrid() {
    const grid = document.getElementById('scenarioGrid');
    if (!grid) {
        console.warn('scenarioGrid element not found');
        return;
    }

    grid.innerHTML = '';

    if (allScenarios.length === 0) {
        grid.innerHTML = '<p style="color: #999; text-align: center; padding: 40px 20px;">Loading scenarios...</p>';
        console.log('Scenarios empty, showing loading message');
        return;
    }

    console.log('Generating', allScenarios.length, 'scenario chips');
    allScenarios.forEach((scenario, index) => {
        const chip = document.createElement('div');
        chip.className = 'scenario-chip';
        const icon = getScenarioIcon(scenario.name);
        chip.innerHTML = `<span class="scenario-icon" aria-hidden="true">${icon}</span><span class="scenario-text">${scenario.name}</span>`;
        chip.title = scenario.name;
        chip.style.cursor = 'pointer';
        chip.onclick = () => {
            console.log('Scenario selected:', scenario.name);
            selectScenario(scenario, chip);
        };
        grid.appendChild(chip);
    });
}

/**
 * 选择场景
 */
function selectScenario(scenario, chipElement) {
    selectedScenario = scenario;

    // 更新选中状态 - 移除所有active类
    document.querySelectorAll('.scenario-chip').forEach(chip => {
        chip.classList.remove('active');
    });
    
    // 为点击的元素添加active类
    if (chipElement) {
        chipElement.classList.add('active');
    }

    // 显示场景权重雷达图
    displayScenarioWeightRadar(scenario);
    
    // 重置结果面板 - 允许重新获取推荐
    const resultPanel = document.getElementById('resultPanel');
    if (resultPanel) {
        resultPanel.style.display = 'none';
    }
    const comparisonRadarContainer = document.getElementById('comparisonRadarContainer');
    if (comparisonRadarContainer) {
        comparisonRadarContainer.style.display = 'none';
    }
}

/**
 * 显示场景权重雷达图
 */
function displayScenarioWeightRadar(scenario) {
    const container = document.getElementById('scenarioWeightRadar');
    if (!container) return;

    container.style.display = 'block';

    setTimeout(() => {
        radarChartManager.createScenarioWeightChart(scenario.name, scenario.weights);
    }, 100);
}

/**
 * 标签页切换
 */
function switchTab(tabName, tabButtonElement) {
    // 隐藏所有标签内容
    document.querySelectorAll('.tab-content').forEach(tab => {
        tab.classList.remove('active');
    });

    // 移除所有标签按钮的活动状态
    document.querySelectorAll('.tab-button').forEach(btn => {
        btn.classList.remove('active');
    });

    // 显示选中的标签
    const tabElement = document.getElementById(tabName);
    if (tabElement) {
        tabElement.classList.add('active');
    }

    // 标记对应的标签按钮为活动状态
    if (tabButtonElement) {
        tabButtonElement.classList.add('active');
    }

    // 根据标签类型执行相应操作
    if (tabName === 'scenario-comparison') {
        displayScenarioComparison();
    } else if (tabName === 'radar-analysis') {
        displayRadarAnalysis();
    }
}

/**
 * 获取预设场景推荐
 */
async function getPresetScenarioRecommendation() {
    if (!selectedScenario) {
        alert('请先选择一个应用场景');
        return;
    }

    // 隐藏之前的错误提示
    const resultPanel = document.getElementById('resultPanel');
    if (resultPanel) {
        resultPanel.style.display = 'none';
    }
    const errorDiv = document.getElementById('errorMessage');
    if (errorDiv) {
        errorDiv.style.display = 'none';
    }

    try {
        const response = await fetch(`${SCENARIO_API_BASE_URL}/battery/recommend-scenario`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                application_scenario: selectedScenario.name
            })
        });

        if (!response.ok) throw new Error('Recommendation failed');

        const result = await response.json();
        currentAnalysis = result;

        // 延迟一个tick确保DOM更新
        setTimeout(() => {
            displayRecommendationResults(result);
            displayComparisonRadar(result, selectedScenario);
        }, 0);

    } catch (error) {
        console.error('推荐失败:', error);
        alert('推荐失败：' + error.message);
    }
}

/**
 * 获取AI场景推荐
 */
async function getAIScenarioRecommendation() {
    if (!selectedScenario) {
        alert('请先选择一个应用场景');
        return;
    }

    // 隐藏之前的错误提示
    const resultPanel = document.getElementById('resultPanel');
    if (resultPanel) {
        resultPanel.style.display = 'none';
    }
    const errorDiv = document.getElementById('errorMessage');
    if (errorDiv) {
        errorDiv.style.display = 'none';
    }

    try {
        const response = await fetch(`${SCENARIO_API_BASE_URL}/battery/recommend-scenario-ai`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                application_scenario: selectedScenario.name
            })
        });

        if (!response.ok) throw new Error('AI Recommendation failed');

        const result = await response.json();
        currentAnalysis = result;

        // 延迟一个tick确保DOM更新
        setTimeout(() => {
            displayRecommendationResults(result);
            displayComparisonRadar(result, selectedScenario);
        }, 0);

    } catch (error) {
        console.error('AI推荐失败:', error);
        alert('AI推荐失败：' + error.message);
    }
}

/**
 * 显示推荐结果
 */
function displayRecommendationResults(result) {
    const panel = document.getElementById('resultPanel');
    if (!panel) return;

    const cathode = result.cathode || {};
    const anode = result.anode || {};
    const electrolyte = result.electrolyte || {};
    const isAiRecommendation = result.recommendation_source === 'AI智能推荐';

    // 保存当前分析结果供分析面板使用
    currentAnalysis = result;

    // 清除任何之前的错误或加载状态
    panel.style.display = 'block';
    
    // 显示材料组合的AI分析（如果是AI推荐且有数据）
    if (isAiRecommendation && result.combination_analysis) {
        const analysisPanel = document.getElementById('combinationAnalysisPanel');
        const analysisText = document.getElementById('combinationAnalysisText');
        if (analysisPanel && analysisText) {
            analysisText.textContent = result.combination_analysis;
            analysisPanel.style.display = 'block';
        }
    } else {
        // 隐藏组合分析面板如果不是AI推荐
        const analysisPanel = document.getElementById('combinationAnalysisPanel');
        if (analysisPanel) {
            analysisPanel.style.display = 'none';
        }
    }
    
    // 更新推荐源标签
    const sourceLabel = panel.querySelector('.recommendation-source') || 
                        document.createElement('div');
    sourceLabel.className = 'recommendation-source';
    sourceLabel.style.cssText = 'text-align: center; margin-bottom: 15px; font-weight: 700; font-size: 1.1rem;';
    sourceLabel.textContent = isAiRecommendation ? '🤖 AI智能推荐方案' : '📊 标准推荐方案';
    sourceLabel.style.color = isAiRecommendation ? '#4a90e2' : '#333';
    if (!panel.querySelector('.recommendation-source')) {
        panel.insertBefore(sourceLabel, panel.firstChild);
    }
    
    // 确保所有元素都能被更新（即使是重复调用）
    try {
        // 正极
        const cathodeNameEl = document.getElementById('cathodeName');
        if (cathodeNameEl) cathodeNameEl.textContent = cathode.name || '--';
        
        const cathodeScoreEl = document.getElementById('cathodeScore');
        if (cathodeScoreEl) cathodeScoreEl.textContent = Math.round(cathode.score || 0);
        
        const cathodeExplanationEl = document.getElementById('cathodeExplanation');
        if (cathodeExplanationEl) cathodeExplanationEl.textContent = cathode.ai_analysis || cathode.explanation || '';
        
        const cathodeCapacityEl = document.getElementById('cathodeCapacity');
        if (cathodeCapacityEl) cathodeCapacityEl.textContent = (cathode.metrics?.capacity || '--') + ' mAh/g';
        
        const cathodeCycleLifeEl = document.getElementById('cathodeCycleLife');
        if (cathodeCycleLifeEl) cathodeCycleLifeEl.textContent = (cathode.metrics?.cycle_life || '--') + ' 次';
        
        const cathodeRateEl = document.getElementById('cathodeRate');
        if (cathodeRateEl) cathodeRateEl.textContent = (cathode.metrics?.rate_performance || '--') + '%';
        
        const cathodeSafetyEl = document.getElementById('cathodeSafety');
        if (cathodeSafetyEl) cathodeSafetyEl.textContent = (cathode.metrics?.safety_score || '--') + '/5.0';

        // 负极
        const anodeNameEl = document.getElementById('anodeName');
        if (anodeNameEl) anodeNameEl.textContent = anode.name || '--';
        
        const anodeScoreEl = document.getElementById('anodeScore');
        if (anodeScoreEl) anodeScoreEl.textContent = Math.round(anode.score || 0);
        
        const anodeExplanationEl = document.getElementById('anodeExplanation');
        if (anodeExplanationEl) anodeExplanationEl.textContent = anode.ai_analysis || anode.explanation || '';
        
        const anodeCapacityEl = document.getElementById('anodeCapacity');
        if (anodeCapacityEl) anodeCapacityEl.textContent = (anode.metrics?.capacity || '--') + ' mAh/g';
        
        const anodeCycleLifeEl = document.getElementById('anodeCycleLife');
        if (anodeCycleLifeEl) anodeCycleLifeEl.textContent = (anode.metrics?.cycle_life || '--') + ' 次';
        
        const anodeRateEl = document.getElementById('anodeRate');
        if (anodeRateEl) anodeRateEl.textContent = (anode.metrics?.rate_performance || '--') + '%';
        
        const anodeSafetyEl = document.getElementById('anodeSafety');
        if (anodeSafetyEl) anodeSafetyEl.textContent = (anode.metrics?.safety_score || '--') + '/5.0';

        // 电解液
        const electrolyteNameEl = document.getElementById('electrolyteName');
        if (electrolyteNameEl) electrolyteNameEl.textContent = electrolyte.name || '--';
        
        const electrolyteScoreEl = document.getElementById('electrolyteScore');
        if (electrolyteScoreEl) electrolyteScoreEl.textContent = Math.round(electrolyte.score || 0);
        
        const electrolyteExplanationEl = document.getElementById('electrolyteExplanation');
        if (electrolyteExplanationEl) electrolyteExplanationEl.textContent = electrolyte.ai_analysis || electrolyte.explanation || '';
        
        const electrolyteConductivityEl = document.getElementById('electrolyteConductivity');
        if (electrolyteConductivityEl) electrolyteConductivityEl.textContent = (electrolyte.metrics?.conductivity || '--') + ' mS/cm';
        
        const electrolyteTempEl = document.getElementById('electrolyteTemp');
        if (electrolyteTempEl) electrolyteTempEl.textContent = electrolyte.metrics?.temperature_range || '--';
        
        const electrolyteSafetyEl = document.getElementById('electrolyteSafety');
        if (electrolyteSafetyEl) electrolyteSafetyEl.textContent = (electrolyte.metrics?.safety_score || '--') + '/5.0';

        // 综合评分
        const overallScoreEl = document.getElementById('overallScore');
        if (overallScoreEl) overallScoreEl.textContent = result.overall_score || '--';

        // 强制面板显示
        panel.style.display = 'block';
    } catch (error) {
        console.error('显示结果时出错:', error);
    }
}

/**
 * 显示对比雷达图
 */
function displayComparisonRadar(result, scenario) {
    const container = document.getElementById('comparisonRadarContainer');
    if (!container) return;

    container.style.display = 'block';

    // 立即销毁旧的图表（关键：必须在创建新的之前）
    const canvas = document.getElementById('comparisonRadarChart');
    if (canvas && window.comparisonChartInstance) {
        try {
            window.comparisonChartInstance.destroy();
            window.comparisonChartInstance = null;
        } catch (e) {
            console.error('销毁旧图表失败:', e);
        }
    }

    setTimeout(() => {
        const manager = new RadarChartManager('comparisonRadarChart');
        
        // 获取推荐材料的性能指标
        const cathode = result.cathode?.metrics || {};
        const anode = result.anode?.metrics || {};

        // 计算平均指标（正负极平均）
        const avgMetrics = {
            capacity: ((cathode.capacity || 0) + (anode.capacity || 0)) / 2,
            cycle_life: ((cathode.cycle_life || 0) + (anode.cycle_life || 0)) / 2,
            rate_performance: ((cathode.rate_performance || 0) + (anode.rate_performance || 0)) / 2,
            safety_score: ((cathode.safety_score || 0) + (anode.safety_score || 0)) / 2,
            cost: ((cathode.cost || 0) + (anode.cost || 0)) / 2,
            temperature_range: ((cathode.temperature_range || 0) + (anode.temperature_range || 0)) / 2  // ✅ 添加温度范围
        };

        const chart = manager.createComparisonChart(scenario.name, scenario.weights, avgMetrics);
        // 保存图表实例供下次销毁使用
        window.comparisonChartInstance = chart;
    }, 100);
}

/**
 * 显示场景权重对比
 */
function displayScenarioComparison() {
    const heatmapContainer = document.getElementById('heatmapContainer');
    if (!heatmapContainer || allScenarios.length === 0) return;

    // 显示热力图
    heatmapContainer.innerHTML = ScenarioHeatmapManager.createHeatmapHTML(allScenarios);

    // 默认雷达图为空：只有选择场景后才加入数据集
    comparisonSelectedScenarioNames = [];
    updateMultiScenarioComparisonRadar();

    // 绑定点击：选择/取消选择某个场景
    bindScenarioComparisonSelection();
}

function bindScenarioComparisonSelection() {
    const rows = document.querySelectorAll('#heatmapContainer .heatmap-row');
    if (!rows || rows.length === 0) return;

    rows.forEach(row => {
        row.addEventListener('click', () => {
            const encoded = row.getAttribute('data-scenario-name') || '';
            const name = encoded ? decodeURIComponent(encoded) : '';
            if (!name) return;

            const existingIndex = comparisonSelectedScenarioNames.indexOf(name);
            if (existingIndex >= 0) {
                comparisonSelectedScenarioNames.splice(existingIndex, 1);
                row.classList.remove('selected');
            } else {
                comparisonSelectedScenarioNames.push(name);
                row.classList.add('selected');
            }

            updateMultiScenarioComparisonRadar();
        });
    });
}

function updateMultiScenarioComparisonRadar() {
    const scenarios = comparisonSelectedScenarioNames
        .map(name => allScenarios.find(s => s && s.name === name))
        .filter(Boolean);

    // 销毁旧图表
    if (window.multiScenarioChartInstance) {
        try {
            window.multiScenarioChartInstance.destroy();
        } catch (e) {}
        window.multiScenarioChartInstance = null;
    }

    // 空态：不加任何场景数据
    const manager = new RadarChartManager('multiScenarioRadarChart');
    if (!scenarios || scenarios.length === 0) {
        window.multiScenarioChartInstance = manager.createChart(
            manager.standardLabels,
            [],
            '📊 多场景权重对比分析（请选择场景加入雷达图）'
        );
        return;
    }

    window.multiScenarioChartInstance = manager.createMultiScenarioChart(scenarios);
}

/**
 * 显示雷达图分析
 */
function displayRadarAnalysis() {
    if (!currentAnalysis || !selectedScenario) {
        alert('请先完成一个推荐流程');
        return;
    }

    const container = document.getElementById('radarAnalysisResult');
    if (!container) return;

    container.style.display = 'block';

    // 立即销毁旧的图表
    destroyRadarAnalysisCharts();

    setTimeout(() => {
        // 创建三个雷达图
        createRadarAnalysisCharts(currentAnalysis, selectedScenario);
        // 填充对比表格
        populateRadarAnalysisTable(currentAnalysis, selectedScenario);
        // 生成综合评价
        generateRadarSummary(currentAnalysis, selectedScenario);
    }, 100);
}

/**
 * 销毁所有雷达分析图表
 */
function destroyRadarAnalysisCharts() {
    const charts = ['radarScenarioWeightChart', 'radarMaterialScoreChart', 'demandVsMaterialChart'];
    charts.forEach(name => {
        if (window[name]) {
            try {
                window[name].destroy();
                window[name] = null;
            } catch(e) {}
        }
    });
}

/**
 * 创建雷达分析图表
 */
function createRadarAnalysisCharts(analysis, scenario) {
    // 1. 场景权重分析图
    createScenarioWeightRadarChart(scenario);
    
    // 2. 材料评分分析图
    createMaterialScoreRadarChart(analysis);
    
    // 3. 需求vs推荐对比图
    createDemandVsMaterialRadarChart(analysis, scenario);
}

/**
 * 创建场景权重雷达图
 */
function createScenarioWeightRadarChart(scenario) {
    const ctx = document.getElementById('radarScenarioWeight');
    if (!ctx) return;

    const weights = scenario.weights || {};
    const labels = ['容量', '循环寿命', '倍率性能', '安全性', '成本', '温度范围'];
    const keys = ['capacity', 'cycle_life', 'rate_performance', 'safety', 'cost', 'temperature_range'];
    
    // 转换为百分比（0-100）
    const data = keys.map(key => {
        const weight = weights[key] || 0;
        return Math.round(weight * 100);
    });

    if (window.radarScenarioWeightChart) {
        window.radarScenarioWeightChart.destroy();
    }

    window.radarScenarioWeightChart = new Chart(ctx, {
        type: 'radar',
        data: {
            labels: labels,
            datasets: [{
                label: scenario.name + ' 权重分布',
                data: data,
                borderColor: '#3498db',
                backgroundColor: 'rgba(52, 152, 219, 0.15)',
                borderWidth: 2.5,
                fill: true,
                pointBackgroundColor: '#3498db',
                pointRadius: 5,
                pointHoverRadius: 7,
                pointBorderColor: '#fff',
                pointBorderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                r: {
                    beginAtZero: true,
                    max: 100,
                    ticks: { 
                        stepSize: 20,
                        callback: function(value) { return value + '%'; }
                    },
                    grid: { color: 'rgba(200, 200, 200, 0.3)' }
                }
            },
            plugins: {
                legend: { 
                    display: true, 
                    position: 'top',
                    labels: { font: { size: 12 } }
                }
            }
        }
    });
}

/**
 * 创建材料评分雷达图
 */
function createMaterialScoreRadarChart(analysis) {
    const ctx = document.getElementById('radarMaterialScore');
    if (!ctx) return;

    // 从分析结果中提取各维度评分
    const cathode = analysis.cathode || {};
    const anode = analysis.anode || {};
    const electrolyte = analysis.electrolyte || {};

    // 计算综合评分（满分100分）
    const cathodeScore = parseInt(document.getElementById('cathodeScore')?.textContent || 0);
    const anodeScore = parseInt(document.getElementById('anodeScore')?.textContent || 0);
    const electrolyteScore = parseInt(document.getElementById('electrolyteScore')?.textContent || 0);

    // 从材料属性推算各维度评分
    const materialScores = {
        '容量': Math.round((cathodeScore * 0.9 + anodeScore * 0.85) / 2),
        '循环寿命': Math.round((cathodeScore * 0.85 + anodeScore * 0.9) / 2),
        '倍率性能': Math.round((cathodeScore * 0.8 + anodeScore * 0.85) / 2),
        '安全性': Math.round((cathodeScore * 0.95 + anodeScore * 0.95) / 2),
        '成本': Math.round((cathodeScore * 0.7 + anodeScore * 0.7) / 2),
        '温度范围': Math.round((cathodeScore * 0.88 + anodeScore * 0.92) / 2)
    };

    const labels = Object.keys(materialScores);
    const data = Object.values(materialScores);

    if (window.radarMaterialScoreChart) {
        window.radarMaterialScoreChart.destroy();
    }

    window.radarMaterialScoreChart = new Chart(ctx, {
        type: 'radar',
        data: {
            labels: labels,
            datasets: [{
                label: '推荐材料综合评分',
                data: data,
                borderColor: '#27ae60',
                backgroundColor: 'rgba(39, 174, 96, 0.15)',
                borderWidth: 2.5,
                fill: true,
                pointBackgroundColor: '#27ae60',
                pointRadius: 5,
                pointHoverRadius: 7,
                pointBorderColor: '#fff',
                pointBorderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                r: {
                    beginAtZero: true,
                    max: 100,
                    ticks: { 
                        stepSize: 20,
                        callback: function(value) { return value + '分'; }
                    },
                    grid: { color: 'rgba(200, 200, 200, 0.3)' }
                }
            },
            plugins: {
                legend: { 
                    display: true, 
                    position: 'top',
                    labels: { font: { size: 12 } }
                }
            }
        }
    });
}

/**
 * 创建需求vs推荐对比雷达图
 */
function createDemandVsMaterialRadarChart(analysis, scenario) {
    const ctx = document.getElementById('demandVsMaterialRadar');
    if (!ctx) return;

    // 场景需求权重
    const weights = scenario.weights || {};
    const labels = ['容量', '循环寿命', '倍率性能', '安全性', '成本', '温度范围'];
    const keys = ['capacity', 'cycle_life', 'rate_performance', 'safety', 'cost', 'temperature_range'];
    
    const demandData = keys.map(key => {
        const weight = weights[key] || 0;
        return Math.round(weight * 100);
    });

    // 推荐材料评分
    const cathodeScore = parseInt(document.getElementById('cathodeScore')?.textContent || 0);
    const anodeScore = parseInt(document.getElementById('anodeScore')?.textContent || 0);

    const materialData = [
        Math.round((cathodeScore * 0.9 + anodeScore * 0.85) / 2),    // 容量
        Math.round((cathodeScore * 0.85 + anodeScore * 0.9) / 2),    // 循环寿命
        Math.round((cathodeScore * 0.8 + anodeScore * 0.85) / 2),    // 倍率性能
        Math.round((cathodeScore * 0.95 + anodeScore * 0.95) / 2),   // 安全性
        Math.round((cathodeScore * 0.7 + anodeScore * 0.7) / 2),     // 成本
        Math.round((cathodeScore * 0.88 + anodeScore * 0.92) / 2)    // 温度范围
    ];

    if (window.demandVsMaterialChart) {
        window.demandVsMaterialChart.destroy();
    }

    window.demandVsMaterialChart = new Chart(ctx, {
        type: 'radar',
        data: {
            labels: labels,
            datasets: [
                {
                    label: '场景需求权重',
                    data: demandData,
                    borderColor: '#e74c3c',
                    backgroundColor: 'rgba(231, 76, 60, 0.08)',
                    borderWidth: 2.5,
                    fill: true,
                    pointBackgroundColor: '#e74c3c',
                    pointRadius: 4,
                    pointHoverRadius: 6,
                    borderDash: [5, 5],
                    pointBorderColor: '#fff',
                    pointBorderWidth: 2
                },
                {
                    label: '推荐材料评分',
                    data: materialData,
                    borderColor: '#27ae60',
                    backgroundColor: 'rgba(39, 174, 96, 0.12)',
                    borderWidth: 2.5,
                    fill: true,
                    pointBackgroundColor: '#27ae60',
                    pointRadius: 4,
                    pointHoverRadius: 6,
                    pointBorderColor: '#fff',
                    pointBorderWidth: 2
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                r: {
                    beginAtZero: true,
                    max: 100,
                    ticks: { 
                        stepSize: 20,
                        callback: function(value) { return value; }
                    },
                    grid: { color: 'rgba(200, 200, 200, 0.3)' }
                }
            },
            plugins: {
                legend: { 
                    display: true, 
                    position: 'top',
                    labels: { font: { size: 12 } }
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return context.dataset.label + ': ' + context.parsed.r + '%';
                        }
                    }
                }
            }
        }
    });
}

/**
 * 填充雷达分析表格
 */
function populateRadarAnalysisTable(analysis, scenario) {
    const tbody = document.getElementById('radarAnalysisTableBody');
    if (!tbody) return;

    const weights = scenario.weights || {};
    const labels = ['容量', '循环寿命', '倍率性能', '安全性', '成本', '温度范围'];
    const keys = ['capacity', 'cycle_life', 'rate_performance', 'safety', 'cost', 'temperature_range'];
    
    const cathodeScoreRaw = Number.parseInt(document.getElementById('cathodeScore')?.textContent ?? '0', 10);
    const anodeScoreRaw = Number.parseInt(document.getElementById('anodeScore')?.textContent ?? '0', 10);
    const cathodeScore = Number.isFinite(cathodeScoreRaw) ? cathodeScoreRaw : 0;
    const anodeScore = Number.isFinite(anodeScoreRaw) ? anodeScoreRaw : 0;

    const materialScores = [
        Math.round((cathodeScore * 0.9 + anodeScore * 0.85) / 2),
        Math.round((cathodeScore * 0.85 + anodeScore * 0.9) / 2),
        Math.round((cathodeScore * 0.8 + anodeScore * 0.85) / 2),
        Math.round((cathodeScore * 0.95 + anodeScore * 0.95) / 2),
        Math.round((cathodeScore * 0.7 + anodeScore * 0.7) / 2),
        Math.round((cathodeScore * 0.88 + anodeScore * 0.92) / 2)
    ];

    let html = '';
    for (let i = 0; i < labels.length; i++) {
        const demandWeight = Number(weights[keys[i]]) || 0;
        const demandPercent = Math.round(demandWeight * 100);
        const materialScore = materialScores[i];

        // 更宽松：在标准化分数基础上加“低权重宽容度”加成（权重越低越宽松）
        // 例如权重 0.05 → +19，权重 0.60 → +8
        const baseScore = Math.round(Math.max(0, Math.min(materialScore, 100)));
        const bonus = Math.round(Math.max(0, Math.min(20, (1 - demandWeight) * 20)));
        const matchDegree = Math.round(Math.max(0, Math.min(100, baseScore + bonus)));
        
        // 评价规则
        let evaluation = '❌ 不匹配';
        let evaluationColor = '#e74c3c';
        
        if (matchDegree >= 75) {
            evaluation = '✅ 完美匹配';
            evaluationColor = '#27ae60';
        } else if (matchDegree >= 55) {
            evaluation = '✓ 良好匹配';
            evaluationColor = '#3498db';
        } else if (matchDegree >= 35) {
            evaluation = '△ 基本满足';
            evaluationColor = '#f39c12';
        } else if (matchDegree >= 15) {
            evaluation = '✗ 需要改进';
            evaluationColor = '#e67e22';
        }

        html += `<tr style="border-bottom: 1px solid #ddd;">
            <td style="padding: 12px; text-align: left; font-weight: 500;">${labels[i]}</td>
            <td style="padding: 12px; text-align: center; color: #3498db; font-weight: 500;">${demandPercent}%</td>
            <td style="padding: 12px; text-align: center; color: #27ae60; font-weight: 500;">${materialScore}分</td>
            <td style="padding: 12px; text-align: center; color: #2c3e50; font-weight: 600;">${matchDegree}%</td>
            <td style="padding: 12px; text-align: left; color: ${evaluationColor}; font-weight: 500;">${evaluation}</td>
        </tr>`;
    }
    
    tbody.innerHTML = html;
}

/**
 * 生成雷达分析综合评价
 */
function generateRadarSummary(analysis, scenario) {
    const summaryText = document.getElementById('radarSummaryText');
    if (!summaryText) return;

    const weights = scenario.weights || {};
    const cathodeScore = parseInt(document.getElementById('cathodeScore')?.textContent || 0);
    const anodeScore = parseInt(document.getElementById('anodeScore')?.textContent || 0);

    // 计算整体匹配度
    const totalMatch = Math.round(((cathodeScore + anodeScore) / 2 + 50) / 2);

    // 分析最强匹配的维度
    const keys = ['capacity', 'cycle_life', 'rate_performance', 'safety', 'cost', 'temperature_range'];
    const labels = ['容量', '循环寿命', '倍率性能', '安全性', '成本', '温度范围'];
    
    let bestDimension = '';
    let bestScore = 0;
    
    for (let i = 0; i < keys.length; i++) {
        const weight = weights[keys[i]] || 0;
        if (weight > bestScore) {
            bestScore = weight;
            bestDimension = labels[i];
        }
    }

    // 生成综合评价文本
    let summary = `<strong>推荐指数：${totalMatch}/100 分</strong><br><br>`;
    summary += `本次推荐的 <strong>${scenario.name}</strong> 方案中：<br>`;
    summary += `• 推荐材料整体评分：<strong>${Math.round((cathodeScore + anodeScore) / 2)} 分</strong><br>`;
    summary += `• 场景最优先维度：<strong>${bestDimension} (${Math.round(bestScore * 100)}% 权重)</strong><br>`;
    summary += `• 整体匹配度：<strong>${totalMatch}%</strong><br><br>`;

    if (totalMatch >= 80) {
        summary += `✅ <strong>推荐非常合适</strong>：推荐材料与场景需求高度契合，可直接采用。`;
    } else if (totalMatch >= 60) {
        summary += `✓ <strong>推荐较为合适</strong>：推荐材料满足场景主要需求，可以考虑采用。`;
    } else if (totalMatch >= 40) {
        summary += `△ <strong>基本可用</strong>：推荐材料可以满足基本需求，但在某些维度可能需要权衡。`;
    } else {
        summary += `✗ <strong>需要重新评估</strong>：推荐材料与场景需求的契合度较低，建议重新分析或调整要求。`;
    }

    summaryText.innerHTML = summary;
}

/**
 * 分析自定义场景
 */
async function analyzeCustomScenario() {
    const scenarioName = document.getElementById('customScenarioName').value.trim();
    const applicationType = document.getElementById('customScenarioType').value.trim();
    const temperature = document.getElementById('customTemperature').value.trim();
    const cycle = document.getElementById('customCycle').value.trim();
    const description = document.getElementById('customDescription').value.trim();
    const requirements = document.getElementById('customRequirements').value.trim();

    if (!scenarioName || !applicationType || !temperature || !cycle || !description) {
        alert('请填写所有必填项');
        return;
    }

    try {
        const response = await fetch(`${SCENARIO_API_BASE_URL}/battery/analyze-custom-scenario`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                scenario_name: scenarioName,
                application_type: applicationType,
                temperature_range: temperature,
                cycle_requirements: cycle,
                description: description,
                special_requirements: requirements,
                use_deepseek: document.getElementById('useDeepseek').checked
            })
        });

        if (!response.ok) throw new Error('Analysis failed');

        const result = await response.json();
        displayCustomAnalysisResult(result);
        updateCustomWeightSliders(result.weights_used || result.weights);

    } catch (error) {
        alert('分析失败：' + error.message);
    }
}

/**
 * 显示自定义场景分析结果
 */
function displayCustomAnalysisResult(result) {
    const resultDiv = document.getElementById('customAnalysisResult');
    if (!resultDiv) return;

    resultDiv.style.display = 'block';

    const source = result.analysis_source ? `（来源：${result.analysis_source === 'deepseek' ? 'DeepSeek AI' : '规则引擎'}）` : '';
    document.getElementById('aiAnalysis').textContent = (result.analysis || '') + source;

    const weightsDisplay = document.getElementById('customWeightDisplay');
    if (weightsDisplay) {
        weightsDisplay.innerHTML = `
            <table style="width: 100%; border-collapse: collapse;">
                <tr><th style="border: 1px solid #ccc; padding: 10px;">指标</th><th style="border: 1px solid #ccc; padding: 10px;">权重</th></tr>
                <tr><td style="border: 1px solid #ccc; padding: 10px;">容量</td><td style="border: 1px solid #ccc; padding: 10px; text-align: right;">${(result.weights.capacity * 100).toFixed(0)}%</td></tr>
                <tr><td style="border: 1px solid #ccc; padding: 10px;">循环寿命</td><td style="border: 1px solid #ccc; padding: 10px; text-align: right;">${(result.weights.cycle_life * 100).toFixed(0)}%</td></tr>
                <tr><td style="border: 1px solid #ccc; padding: 10px;">倍率性能</td><td style="border: 1px solid #ccc; padding: 10px; text-align: right;">${(result.weights.rate_performance * 100).toFixed(0)}%</td></tr>
                <tr><td style="border: 1px solid #ccc; padding: 10px;">安全性</td><td style="border: 1px solid #ccc; padding: 10px; text-align: right;">${(result.weights.safety * 100).toFixed(0)}%</td></tr>
                <tr><td style="border: 1px solid #ccc; padding: 10px;">成本</td><td style="border: 1px solid #ccc; padding: 10px; text-align: right;">${(result.weights.cost * 100).toFixed(0)}%</td></tr>
            </table>
        `;
    }

    customWeights = result.weights;
}

/**
 * 获取自定义场景推荐
 */
async function getCustomScenarioRecommendation() {
    const scenarioName = document.getElementById('customScenarioName').value.trim();
    const applicationType = document.getElementById('customScenarioType').value.trim();
    const temperature = document.getElementById('customTemperature').value.trim();
    const cycle = document.getElementById('customCycle').value.trim();
    const description = document.getElementById('customDescription').value.trim();
    const requirements = document.getElementById('customRequirements').value.trim();

    if (!scenarioName || !applicationType || !temperature || !cycle || !description) {
        alert('请填写所有必填项');
        return;
    }

    try {
        const response = await fetch(`${SCENARIO_API_BASE_URL}/battery/recommend-custom-scenario`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                scenario_name: scenarioName,
                application_type: applicationType,
                temperature_range: temperature,
                cycle_requirements: cycle,
                description: description,
                special_requirements: requirements,
                use_deepseek: document.getElementById('useDeepseek').checked
            })
        });

        if (!response.ok) throw new Error('Recommendation failed');

        const result = await response.json();
        displayCustomRecommendationResults(result);

    } catch (error) {
        alert('推荐失败：' + error.message);
    }
}

/**
 * 显示自定义场景推荐结果
 */
function displayCustomRecommendationResults(result) {
    const resultPanel = document.getElementById('customResultPanel');
    if (!resultPanel) return;

    resultPanel.style.display = 'block';

    const recommendations = result.recommendations;

    let html = '<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 20px;">';

    // 正极
    html += `
        <div class="recommendation-card">
            <h4>✚ 推荐正极</h4>
            <h3>${recommendations.cathode?.name || '--'}</h3>
            <div class="score-badge">${Math.round(recommendations.cathode?.score || 0)}</div>
            <p>比容量: ${recommendations.cathode?.metrics?.capacity || '--'} mAh/g</p>
            <p>循环寿命: ${recommendations.cathode?.metrics?.cycle_life || '--'}</p>
            <p>倍率性能: ${recommendations.cathode?.metrics?.rate_performance || '--'}%</p>
            <p>安全评分: ${recommendations.cathode?.metrics?.safety_score || '--'}/5.0</p>
        </div>
    `;

    // 负极
    html += `
        <div class="recommendation-card">
            <h4>➖ 推荐负极</h4>
            <h3>${recommendations.anode?.name || '--'}</h3>
            <div class="score-badge">${Math.round(recommendations.anode?.score || 0)}</div>
            <p>比容量: ${recommendations.anode?.metrics?.capacity || '--'} mAh/g</p>
            <p>循环寿命: ${recommendations.anode?.metrics?.cycle_life || '--'}</p>
            <p>倍率性能: ${recommendations.anode?.metrics?.rate_performance || '--'}%</p>
            <p>安全评分: ${recommendations.anode?.metrics?.safety_score || '--'}/5.0</p>
        </div>
    `;

    // 电解液
    html += `
        <div class="recommendation-card">
            <h4>🧪 推荐电解液</h4>
            <h3>${recommendations.electrolyte?.name || '--'}</h3>
            <div class="score-badge">${Math.round(recommendations.electrolyte?.score || 0)}</div>
            <p>导电率: ${recommendations.electrolyte?.metrics?.conductivity || '--'} mS/cm</p>
            <p>温度范围: ${recommendations.electrolyte?.metrics?.temperature_range || '--'}</p>
            <p>安全评分: ${recommendations.electrolyte?.metrics?.safety_score || '--'}/5.0</p>
        </div>
    `;

    html += '</div>';

    // 综合评分
    html += `
        <div style="text-align: center; margin-top: 30px; padding: 20px; background: #f0f0f0; border-radius: 8px;">
            <h3>综合评分</h3>
            <div style="font-size: 48px; font-weight: bold; color: #007bff;">${result.recommendations.overall_score || '--'}</div>
            <p>${result.ai_insights}</p>
        </div>
    `;

    document.getElementById('customResults').innerHTML = html;
}

/**
 * 更新自定义权重滑块
 */
function updateCustomWeights() {
    const capacity = parseInt(document.getElementById('customWeightCapacity')?.value || 25) / 100;
    const cycle = parseInt(document.getElementById('customWeightCycle')?.value || 25) / 100;
    const rate = parseInt(document.getElementById('customWeightRate')?.value || 20) / 100;
    const safety = parseInt(document.getElementById('customWeightSafety')?.value || 25) / 100;
    const cost = parseInt(document.getElementById('customWeightCost')?.value || 5) / 100;

    document.getElementById('customCapacityValue').textContent = capacity.toFixed(2);
    document.getElementById('customCycleValue').textContent = cycle.toFixed(2);
    document.getElementById('customRateValue').textContent = rate.toFixed(2);
    document.getElementById('customSafetyValue').textContent = safety.toFixed(2);
    document.getElementById('customCostValue').textContent = cost.toFixed(2);

    const total = capacity + cycle + rate + safety + cost;
    document.getElementById('customWeightTotal').textContent = total.toFixed(2);
    document.getElementById('customWeightTotal').style.color = Math.abs(total - 1.0) < 0.01 ? 'green' : 'orange';

    customWeights = { capacity, cycle_life: cycle, rate_performance: rate, safety, cost };
}

/**
 * 初始化自定义权重滑块显示
 */
function updateCustomWeightSliders(weights) {
    if (!weights) return;

    document.getElementById('customWeightCapacity').value = (weights.capacity * 100).toFixed(0);
    document.getElementById('customWeightCycle').value = (weights.cycle_life * 100).toFixed(0);
    document.getElementById('customWeightRate').value = (weights.rate_performance * 100).toFixed(0);
    document.getElementById('customWeightSafety').value = (weights.safety * 100).toFixed(0);
    document.getElementById('customWeightCost').value = (weights.cost * 100).toFixed(0);

    updateCustomWeights();
}

/**
 * 生成PDF报告
 */
function generatePdfReport() {
    const resultPanel = document.getElementById('resultPanel');
    if (!resultPanel || resultPanel.style.display === 'none') {
        alert('请先获取推荐结果！');
        return;
    }

    showReportStatus('正在准备PDF报告...');
    
    // 首先尝试简洁的方式
    try {
        // 使用简洁方案：直接打印方式（最可靠）
        setTimeout(() => {
            generateSimplePdfReport();
        }, 300);
    } catch (error) {
        console.error('PDF生成出错:', error);
        showReportStatus('❌ PDF生成失败', 3000);
    }
}

/**
 * 简洁的PDF生成方案 - 直接打印
 */
function generateSimplePdfReport() {
    try {
        const content = generateReportContent();
        
        // 创建打印窗口
        const printWindow = window.open('', '', 'width=1000,height=800');
        
        if (!printWindow) {
            showReportStatus('❌ 浏览器阻止了弹窗，请允许弹窗并重试', 3000);
            return;
        }
        
        // HTML内容
        const html = `
<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <title>电池推荐报告</title>
    <style>
        body { font-family: Arial, SimSun, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 20px; background: #fff; }
        .report { max-width: 900px; margin: 0 auto; }
        h1 { text-align: center; color: #2E7D32; border-bottom: 3px solid #4CAF50; padding: 15px 0; margin-bottom: 30px; }
        h2 { color: #2E7D32; border-left: 5px solid #4CAF50; padding-left: 10px; margin: 25px 0 15px; page-break-after: avoid; }
        table { width: 100%; border-collapse: collapse; margin: 15px 0; }
        th, td { border: 1px solid #ddd; padding: 12px; text-align: left; }
        th { background-color: #4CAF50; color: white; }
        tr:nth-child(even) { background: #f9f9f9; }
        .section { margin: 15px 0; padding: 15px; background: #f5f5f5; border-radius: 4px; page-break-inside: avoid; }
        .metric { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #eee; }
        .label { font-weight: bold; color: #4CAF50; width: 30%; }
        .value { width: 70%; }
        .analysis { background: #e8f5e9; padding: 12px; border-left: 4px solid #4CAF50; margin: 10px 0; }
        .footer { margin-top: 40px; padding-top: 20px; border-top: 2px solid #ddd; text-align: center; color: #999; font-size: 12px; }
        @media print { body { margin: 0; padding: 10mm; } .section, h2 { page-break-inside: avoid; } .footer { page-break-before: always; } }
    </style>
</head>
<body>
    <div class="report">
        ${content}
        <div class="footer">
            <p>生成时间: ${new Date().toLocaleString('zh-CN')}</p>
            <p>电池材料智能推荐平台 © 2024</p>
            <p style="font-size: 11px; color: #ccc;">请使用浏览器打印功能（Ctrl+P）选择"另存为PDF"保存</p>
        </div>
    </div>
    <script>
        window.onload = function() {
            setTimeout(function() { 
                window.print(); 
            }, 300);
        };
    </script>
</body>
</html>
        `;
        
        printWindow.document.write(html);
        printWindow.document.close();
        
        showReportStatus('✅ PDF已准备就绪 - 请在打印窗口选择"另存为PDF"', 3500);
        
    } catch (error) {
        console.error('简洁PDF方案失败:', error);
        showReportStatus('⚠️ 使用备用方案...', 2000);
        setTimeout(() => generatePdfWithHtml2pdf(), 500);
    }
}

/**
 * 使用html2pdf库生成PDF
 */
function generatePdfWithHtml2pdf() {
    try {
        const content = generateReportContent();
        
        // 创建临时元素用于PDF转换
        const element = document.createElement('div');
        element.id = 'pdfContent';
        element.innerHTML = content;
        element.style.padding = '20px';
        element.style.backgroundColor = 'white';
        element.style.color = '#333';
        element.style.fontFamily = 'Arial, sans-serif';
        element.style.fontSize = '12px';
        element.style.lineHeight = '1.6';
        element.style.width = '210mm';  // A4宽度
        
        // 临时添加到文档中，以便html2canvas能够渲染
        document.body.appendChild(element);
        
        // 配置pdf选项 - 简化配置以提高兼容性
        const opt = {
            margin: [10, 10, 10, 10],
            filename: `电池推荐报告_${new Date().getTime()}.pdf`,
            image: { 
                type: 'jpeg', 
                quality: 0.92 
            },
            html2canvas: { 
                scale: 1.5,
                useCORS: true,
                allowTaint: true,
                logging: false,
                backgroundColor: '#ffffff'
            },
            jsPDF: { 
                orientation: 'portrait', 
                unit: 'mm', 
                format: 'a4',
                compress: true
            },
            pagebreak: { 
                mode: ['avoid-all', 'css', 'legacy'] 
            }
        };
        
        // 生成PDF
        html2pdf()
            .set(opt)
            .from(element)
            .save()
            .then(() => {
                if (document.body.contains(element)) {
                    document.body.removeChild(element);
                }
                showReportStatus('✅ PDF报告生成成功！', 2000);
            })
            .catch(err => {
                console.error('html2pdf生成失败:', err);
                if (document.body.contains(element)) {
                    document.body.removeChild(element);
                }
                showReportStatus('⚠️ 切换到备用方案...', 1500);
                setTimeout(() => generatePdfWithPrint(), 500);
            });
    } catch (error) {
        console.error('html2pdf生成异常:', error);
        showReportStatus('⚠️ 使用备用方案...', 1000);
        setTimeout(() => generatePdfWithPrint(), 500);
    }
}

/**
 * 备用方案：生成HTML并打开打印
 */
function generatePdfWithPrint() {
    try {
        const content = generateReportContent();
        const printWindow = window.open('', '_blank');
        
        const htmlContent = `
<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>电池推荐报告</title>
    <style>
        * {
            margin: 0;
            padding: 0;
        }
        body {
            font-family: 'Microsoft YaHei', Arial, sans-serif;
            line-height: 1.6;
            color: #333;
            background-color: #fff;
        }
        .container {
            max-width: 900px;
            margin: 0 auto;
            padding: 20px;
        }
        h1 {
            text-align: center;
            color: #4CAF50;
            border-bottom: 3px solid #4CAF50;
            padding-bottom: 10px;
            margin-bottom: 20px;
        }
        h2 {
            color: #2E7D32;
            border-left: 4px solid #4CAF50;
            padding-left: 10px;
            margin-top: 25px;
            margin-bottom: 12px;
        }
        .section {
            margin: 20px 0;
            padding: 15px;
            background-color: #f5f5f5;
            border-radius: 4px;
        }
        .metric-row {
            display: flex;
            justify-content: space-between;
            padding: 8px 0;
            border-bottom: 1px solid #eee;
        }
        .metric-label {
            font-weight: bold;
            color: #4CAF50;
            width: 30%;
        }
        .metric-value {
            width: 70%;
            text-align: left;
        }
        table {
            width: 100%;
            border-collapse: collapse;
            margin: 15px 0;
        }
        th, td {
            border: 1px solid #ddd;
            padding: 10px;
            text-align: left;
        }
        th {
            background-color: #4CAF50;
            color: white;
        }
        tr:nth-child(even) {
            background-color: #f9f9f9;
        }
        .analysis-text {
            background-color: #e8f5e9;
            padding: 12px;
            border-left: 4px solid #4CAF50;
            margin: 10px 0;
            border-radius: 3px;
        }
        .footer {
            margin-top: 40px;
            padding-top: 20px;
            border-top: 2px solid #ddd;
            text-align: center;
            color: #999;
            font-size: 12px;
        }
        .timestamp {
            text-align: right;
            color: #999;
            font-size: 12px;
            margin-top: 10px;
        }
        @media print {
            body {
                margin: 0;
                padding: 0;
            }
            .container {
                padding: 10px;
            }
            .section {
                page-break-inside: avoid;
            }
            h2 {
                page-break-after: avoid;
            }
        }
    </style>
</head>
<body>
    <div class="container">
        ${content}
        <div class="footer">
            <div class="timestamp">
                生成时间: ${new Date().toLocaleString()}
            </div>
            <p>电池材料智能推荐平台</p>
        </div>
    </div>
    <script>
        // 页面加载完成后自动打开打印
        window.addEventListener('load', function() {
            setTimeout(function() {
                window.print();
            }, 500);
        });
    </script>
</body>
</html>
        `;
        
        if (!printWindow) {
            showReportStatus('❌ 无法打开打印窗口，请检查浏览器弹窗设置', 3000);
            return;
        }
        
        printWindow.document.open();
        printWindow.document.write(htmlContent);
        printWindow.document.close();
        
        // 自动打开打印对话框
        setTimeout(() => {
            printWindow.focus();
            printWindow.print();
        }, 800);
        
        showReportStatus('✅ 打印对话框已打开 - 请在打印窗口选择"另存为PDF"', 3000);
    } catch (error) {
        console.error('打印方案生成PDF失败:', error);
        showReportStatus('❌ PDF生成失败，请检查浏览器设置', 3000);
    }
}

/**
 * 生成Excel报告
 */
function generateExcelReport() {
    const resultPanel = document.getElementById('resultPanel');
    if (!resultPanel || resultPanel.style.display === 'none') {
        alert('请先获取推荐结果！');
        return;
    }

    try {
        showReportStatus('正在生成Excel报告...');
        
        // 检查XLSX库是否加载
        if (typeof XLSX === 'undefined') {
            console.warn('XLSX库未加载，使用CSV备用方案');
            showReportStatus('⚠️ Excel库未加载，使用CSV格式代替...', 2000);
            setTimeout(() => generateCsvReport(), 300);
            return;
        }

        // 获取数据
        const cathode = {
            name: document.getElementById('cathodeName')?.textContent || '--',
            score: document.getElementById('cathodeScore')?.textContent || '--',
            capacity: document.getElementById('cathodeCapacity')?.textContent || '--',
            cycleLife: document.getElementById('cathodeCycleLife')?.textContent || '--',
            rate: document.getElementById('cathodeRate')?.textContent || '--',
            safety: document.getElementById('cathodeSafety')?.textContent || '--',
            analysis: document.getElementById('cathodeExplanation')?.textContent || '--'
        };

        const anode = {
            name: document.getElementById('anodeName')?.textContent || '--',
            score: document.getElementById('anodeScore')?.textContent || '--',
            capacity: document.getElementById('anodeCapacity')?.textContent || '--',
            cycleLife: document.getElementById('anodeCycleLife')?.textContent || '--',
            rate: document.getElementById('anodeRate')?.textContent || '--',
            safety: document.getElementById('anodeSafety')?.textContent || '--',
            analysis: document.getElementById('anodeExplanation')?.textContent || '--'
        };

        const electrolyte = {
            name: document.getElementById('electrolyteName')?.textContent || '--',
            score: document.getElementById('electrolyteScore')?.textContent || '--',
            conductivity: document.getElementById('electrolyteConductivity')?.textContent || '--',
            temp: document.getElementById('electrolyteTemp')?.textContent || '--',
            safety: document.getElementById('electrolyteSafety')?.textContent || '--',
            analysis: document.getElementById('electrolyteExplanation')?.textContent || '--'
        };

        const overallScore = document.getElementById('overallScore')?.textContent || '--';
        const combinationAnalysis = document.getElementById('combinationAnalysisText')?.textContent || '无';
        
        // 创建工作簿
        const wb = XLSX.utils.book_new();
        
        try {
            // 工作表1: 推荐总结
            const summary = [
                ['电池材料推荐报告'],
                ['生成时间', new Date().toLocaleString()],
                ['总体评分', overallScore],
                ['材料组合分析', combinationAnalysis]
            ];
            const ws1 = XLSX.utils.aoa_to_sheet(summary);
            ws1['!cols'] = [{wch: 20}, {wch: 50}];
            XLSX.utils.book_append_sheet(wb, ws1, '总结');
        } catch (e) {
            console.error('工作表1创建失败:', e);
        }

        try {
            // 工作表2: 正极材料
            const cathodeData = [
                ['正极材料详细信息'],
                ['指标', '数值'],
                ['名称', cathode.name],
                ['推荐指数', cathode.score],
                ['理论容量', cathode.capacity],
                ['循环寿命', cathode.cycleLife],
                ['倍率性能', cathode.rate],
                ['安全评分', cathode.safety],
                ['AI分析', cathode.analysis]
            ];
            const ws2 = XLSX.utils.aoa_to_sheet(cathodeData);
            ws2['!cols'] = [{wch: 20}, {wch: 50}];
            XLSX.utils.book_append_sheet(wb, ws2, '正极');
        } catch (e) {
            console.error('工作表2创建失败:', e);
        }

        try {
            // 工作表3: 负极材料
            const anodeData = [
                ['负极材料详细信息'],
                ['指标', '数值'],
                ['名称', anode.name],
                ['推荐指数', anode.score],
                ['理论容量', anode.capacity],
                ['循环寿命', anode.cycleLife],
                ['倍率性能', anode.rate],
                ['安全评分', anode.safety],
                ['AI分析', anode.analysis]
            ];
            const ws3 = XLSX.utils.aoa_to_sheet(anodeData);
            ws3['!cols'] = [{wch: 20}, {wch: 50}];
            XLSX.utils.book_append_sheet(wb, ws3, '负极');
        } catch (e) {
            console.error('工作表3创建失败:', e);
        }

        try {
            // 工作表4: 电解液
            const electrolyteData = [
                ['电解液详细信息'],
                ['指标', '数值'],
                ['名称', electrolyte.name],
                ['推荐指数', electrolyte.score],
                ['导电率', electrolyte.conductivity],
                ['工作温度', electrolyte.temp],
                ['安全评分', electrolyte.safety],
                ['AI分析', electrolyte.analysis]
            ];
            const ws4 = XLSX.utils.aoa_to_sheet(electrolyteData);
            ws4['!cols'] = [{wch: 20}, {wch: 50}];
            XLSX.utils.book_append_sheet(wb, ws4, '电解液');
        } catch (e) {
            console.error('工作表4创建失败:', e);
        }

        // 设置工作簿属性
        wb.props = {
            title: '电池推荐报告',
            subject: '电池材料推荐',
            author: '电池材料智能推荐平台',
            created: new Date()
        };

        // 下载文件 - 添加额外的错误处理
        try {
            const filename = `电池推荐报告_${new Date().getTime()}.xlsx`;
            XLSX.writeFile(wb, filename);
            showReportStatus('✅ Excel报告生成成功！', 2000);
        } catch (writeError) {
            console.error('文件写入失败:', writeError);
            showReportStatus('⚠️ Excel保存失败，使用CSV方案...', 2000);
            setTimeout(() => generateCsvReport(), 300);
        }
    } catch (error) {
        console.error('生成Excel失败:', error);
        showReportStatus('❌ Excel生成失败，使用CSV代替...', 2000);
        setTimeout(() => generateCsvReport(), 500);
    }
}

/**
 * 生成文本报告
 */
function generateTxtReport() {
    const resultPanel = document.getElementById('resultPanel');
    if (!resultPanel || resultPanel.style.display === 'none') {
        alert('请先获取推荐结果！');
        return;
    }

    try {
        showReportStatus('正在生成文本报告...');
        
        const timestamp = new Date().toLocaleString();
        let content = `=====================================\n`;
        content += `     电池材料智能推荐平台 - 推荐报告\n`;
        content += `=====================================\n\n`;
        content += `生成时间: ${timestamp}\n\n`;
        
        // 总体信息
        content += `【推荐组合总体评分】\n`;
        const overallScore = document.getElementById('overallScore')?.textContent || '--';
        content += `总体评分: ${overallScore}\n\n`;

        // 组合分析
        const combinationAnalysis = document.getElementById('combinationAnalysisText')?.textContent;
        if (combinationAnalysis) {
            content += `【材料组合AI分析】\n`;
            content += combinationAnalysis + '\n\n';
        }

        // 正极材料
        content += `【正极材料推荐】\n`;
        content += `名称: ${document.getElementById('cathodeName')?.textContent || '--'}\n`;
        content += `推荐指数: ${document.getElementById('cathodeScore')?.textContent || '--'}/100\n`;
        content += `理论容量: ${document.getElementById('cathodeCapacity')?.textContent || '--'}\n`;
        content += `循环寿命: ${document.getElementById('cathodeCycleLife')?.textContent || '--'}\n`;
        content += `倍率性能: ${document.getElementById('cathodeRate')?.textContent || '--'}\n`;
        content += `安全评分: ${document.getElementById('cathodeSafety')?.textContent || '--'}\n`;
        content += `\nAI分析:\n`;
        content += document.getElementById('cathodeExplanation')?.textContent || '--';
        content += '\n\n';

        // 负极材料
        content += `【负极材料推荐】\n`;
        content += `名称: ${document.getElementById('anodeName')?.textContent || '--'}\n`;
        content += `推荐指数: ${document.getElementById('anodeScore')?.textContent || '--'}/100\n`;
        content += `理论容量: ${document.getElementById('anodeCapacity')?.textContent || '--'}\n`;
        content += `循环寿命: ${document.getElementById('anodeCycleLife')?.textContent || '--'}\n`;
        content += `倍率性能: ${document.getElementById('anodeRate')?.textContent || '--'}\n`;
        content += `安全评分: ${document.getElementById('anodeSafety')?.textContent || '--'}\n`;
        content += `\nAI分析:\n`;
        content += document.getElementById('anodeExplanation')?.textContent || '--';
        content += '\n\n';

        // 电解液
        content += `【电解液推荐】\n`;
        content += `名称: ${document.getElementById('electrolyteName')?.textContent || '--'}\n`;
        content += `推荐指数: ${document.getElementById('electrolyteScore')?.textContent || '--'}/100\n`;
        content += `导电率: ${document.getElementById('electrolyteConductivity')?.textContent || '--'}\n`;
        content += `工作温度: ${document.getElementById('electrolyteTemp')?.textContent || '--'}\n`;
        content += `安全评分: ${document.getElementById('electrolyteSafety')?.textContent || '--'}\n`;
        content += `\nAI分析:\n`;
        content += document.getElementById('electrolyteExplanation')?.textContent || '--';
        content += '\n\n';

        content += `=====================================\n`;
        content += `报告生成完毕\n`;
        content += `=====================================\n`;

        // 下载文本文件
        const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `电池推荐报告_${new Date().getTime()}.txt`;
        link.click();
        
        showReportStatus('✅ 文本报告生成成功！', 2000);
    } catch (error) {
        console.error('生成文本失败:', error);
        alert('生成文本报告失败，请检查浏览器控制台');
        showReportStatus('❌ 文本生成失败', 3000);
    }
}

/**
 * 生成报告内容
 */
function generateReportContent() {
    const timestamp = new Date().toLocaleString();
    const overallScore = document.getElementById('overallScore')?.textContent || '--';
    const combinationAnalysis = document.getElementById('combinationAnalysisText')?.textContent || '无';

    let html = `
        <div style="font-family: Arial, sans-serif; line-height: 1.8; color: #333;">
            <h1 style="text-align: center; color: #007bff; border-bottom: 3px solid #007bff; padding-bottom: 10px;">
                📊 电池材料智能推荐报告
            </h1>
            
            <div style="margin: 20px 0; padding: 15px; background: #f0f7ff; border-left: 4px solid #007bff;">
                <p><strong>生成时间:</strong> ${timestamp}</p>
                <p><strong>总体评分:</strong> <span style="color: #007bff; font-size: 1.2em; font-weight: bold;">${overallScore}</span></p>
            </div>

            <h2 style="color: #0056b3; border-bottom: 2px solid #0056b3; padding-bottom: 8px;">
                🤖 材料组合AI分析
            </h2>
            <div style="background: #e3f2fd; padding: 15px; border-radius: 5px; margin: 15px 0;">
                ${combinationAnalysis.replace(/\n/g, '<br>')}
            </div>

            <h2 style="color: #0056b3; border-bottom: 2px solid #0056b3; padding-bottom: 8px; margin-top: 30px;">
                ⚡ 正极材料详情
            </h2>
            <table style="width: 100%; border-collapse: collapse; margin: 15px 0;">
                <tr style="background: #007bff; color: white;">
                    <td style="padding: 10px; border: 1px solid #ddd;"><strong>指标</strong></td>
                    <td style="padding: 10px; border: 1px solid #ddd;"><strong>数值</strong></td>
                </tr>
                <tr>
                    <td style="padding: 10px; border: 1px solid #ddd;">名称</td>
                    <td style="padding: 10px; border: 1px solid #ddd;">${document.getElementById('cathodeName')?.textContent || '--'}</td>
                </tr>
                <tr style="background: #f9f9f9;">
                    <td style="padding: 10px; border: 1px solid #ddd;">推荐指数</td>
                    <td style="padding: 10px; border: 1px solid #ddd;">${document.getElementById('cathodeScore')?.textContent || '--'}/100</td>
                </tr>
                <tr>
                    <td style="padding: 10px; border: 1px solid #ddd;">理论容量</td>
                    <td style="padding: 10px; border: 1px solid #ddd;">${document.getElementById('cathodeCapacity')?.textContent || '--'}</td>
                </tr>
                <tr style="background: #f9f9f9;">
                    <td style="padding: 10px; border: 1px solid #ddd;">循环寿命</td>
                    <td style="padding: 10px; border: 1px solid #ddd;">${document.getElementById('cathodeCycleLife')?.textContent || '--'}</td>
                </tr>
                <tr>
                    <td style="padding: 10px; border: 1px solid #ddd;">倍率性能</td>
                    <td style="padding: 10px; border: 1px solid #ddd;">${document.getElementById('cathodeRate')?.textContent || '--'}</td>
                </tr>
                <tr style="background: #f9f9f9;">
                    <td style="padding: 10px; border: 1px solid #ddd;">安全评分</td>
                    <td style="padding: 10px; border: 1px solid #ddd;">${document.getElementById('cathodeSafety')?.textContent || '--'}</td>
                </tr>
            </table>
            <div style="background: #fff3cd; padding: 12px; border-radius: 4px; margin: 15px 0;">
                <strong>AI分析:</strong> ${document.getElementById('cathodeExplanation')?.textContent || '--'}
            </div>

            <h2 style="color: #0056b3; border-bottom: 2px solid #0056b3; padding-bottom: 8px; margin-top: 30px;">
                ⬇️ 负极材料详情
            </h2>
            <table style="width: 100%; border-collapse: collapse; margin: 15px 0;">
                <tr style="background: #007bff; color: white;">
                    <td style="padding: 10px; border: 1px solid #ddd;"><strong>指标</strong></td>
                    <td style="padding: 10px; border: 1px solid #ddd;"><strong>数值</strong></td>
                </tr>
                <tr>
                    <td style="padding: 10px; border: 1px solid #ddd;">名称</td>
                    <td style="padding: 10px; border: 1px solid #ddd;">${document.getElementById('anodeName')?.textContent || '--'}</td>
                </tr>
                <tr style="background: #f9f9f9;">
                    <td style="padding: 10px; border: 1px solid #ddd;">推荐指数</td>
                    <td style="padding: 10px; border: 1px solid #ddd;">${document.getElementById('anodeScore')?.textContent || '--'}/100</td>
                </tr>
                <tr>
                    <td style="padding: 10px; border: 1px solid #ddd;">理论容量</td>
                    <td style="padding: 10px; border: 1px solid #ddd;">${document.getElementById('anodeCapacity')?.textContent || '--'}</td>
                </tr>
                <tr style="background: #f9f9f9;">
                    <td style="padding: 10px; border: 1px solid #ddd;">循环寿命</td>
                    <td style="padding: 10px; border: 1px solid #ddd;">${document.getElementById('anodeCycleLife')?.textContent || '--'}</td>
                </tr>
                <tr>
                    <td style="padding: 10px; border: 1px solid #ddd;">倍率性能</td>
                    <td style="padding: 10px; border: 1px solid #ddd;">${document.getElementById('anodeRate')?.textContent || '--'}</td>
                </tr>
                <tr style="background: #f9f9f9;">
                    <td style="padding: 10px; border: 1px solid #ddd;">安全评分</td>
                    <td style="padding: 10px; border: 1px solid #ddd;">${document.getElementById('anodeSafety')?.textContent || '--'}</td>
                </tr>
            </table>
            <div style="background: #fff3cd; padding: 12px; border-radius: 4px; margin: 15px 0;">
                <strong>AI分析:</strong> ${document.getElementById('anodeExplanation')?.textContent || '--'}
            </div>

            <h2 style="color: #0056b3; border-bottom: 2px solid #0056b3; padding-bottom: 8px; margin-top: 30px;">
                🧪 电解液详情
            </h2>
            <table style="width: 100%; border-collapse: collapse; margin: 15px 0;">
                <tr style="background: #007bff; color: white;">
                    <td style="padding: 10px; border: 1px solid #ddd;"><strong>指标</strong></td>
                    <td style="padding: 10px; border: 1px solid #ddd;"><strong>数值</strong></td>
                </tr>
                <tr>
                    <td style="padding: 10px; border: 1px solid #ddd;">名称</td>
                    <td style="padding: 10px; border: 1px solid #ddd;">${document.getElementById('electrolyteName')?.textContent || '--'}</td>
                </tr>
                <tr style="background: #f9f9f9;">
                    <td style="padding: 10px; border: 1px solid #ddd;">推荐指数</td>
                    <td style="padding: 10px; border: 1px solid #ddd;">${document.getElementById('electrolyteScore')?.textContent || '--'}/100</td>
                </tr>
                <tr>
                    <td style="padding: 10px; border: 1px solid #ddd;">导电率</td>
                    <td style="padding: 10px; border: 1px solid #ddd;">${document.getElementById('electrolyteConductivity')?.textContent || '--'}</td>
                </tr>
                <tr style="background: #f9f9f9;">
                    <td style="padding: 10px; border: 1px solid #ddd;">工作温度</td>
                    <td style="padding: 10px; border: 1px solid #ddd;">${document.getElementById('electrolyteTemp')?.textContent || '--'}</td>
                </tr>
                <tr>
                    <td style="padding: 10px; border: 1px solid #ddd;">安全评分</td>
                    <td style="padding: 10px; border: 1px solid #ddd;">${document.getElementById('electrolyteSafety')?.textContent || '--'}</td>
                </tr>
            </table>
            <div style="background: #fff3cd; padding: 12px; border-radius: 4px; margin: 15px 0;">
                <strong>AI分析:</strong> ${document.getElementById('electrolyteExplanation')?.textContent || '--'}
            </div>

            <div style="margin-top: 40px; padding-top: 20px; border-top: 2px solid #ddd; text-align: center; color: #666; font-size: 0.9em;">
                <p>此报告由电池材料智能推荐平台生成</p>
                <p>报告生成时间: ${timestamp}</p>
            </div>
        </div>
    `;
    return html;
}

/**
 * 显示报告生成状态
 */
function showReportStatus(message, duration = 3000) {
    const statusDiv = document.getElementById('reportStatus');
    if (!statusDiv) return;
    
    statusDiv.textContent = message;
    statusDiv.style.display = 'block';
    
    if (duration > 0) {
        setTimeout(() => {
            statusDiv.style.display = 'none';
        }, duration);
    }
}

/**
 * CSV导出（备用方案）
 */
function generateCsvReport() {
    const resultPanel = document.getElementById('resultPanel');
    if (!resultPanel || resultPanel.style.display === 'none') {
        alert('请先获取推荐结果！');
        return;
    }

    try {
        showReportStatus('正在生成CSV报告...');
        
        // 准备数据
        const overallScore = document.getElementById('overallScore')?.textContent || '--';
        const combinationAnalysis = document.getElementById('combinationAnalysisText')?.textContent || '无';
        
        // 构建CSV内容（使用BOM以确保UTF-8编码正确）
        let csvContent = '\uFEFF'; // UTF-8 BOM
        csvContent += '电池材料推荐报告\n';
        csvContent += new Date().toLocaleString() + '\n\n';
        
        // 总体信息
        csvContent += '总体评分,' + overallScore + '\n';
        csvContent += '材料组合分析,"' + combinationAnalysis.replace(/"/g, '""') + '"\n\n';
        
        // 正极材料
        csvContent += '===正极材料===\n';
        csvContent += '名称,' + (document.getElementById('cathodeName')?.textContent || '--') + '\n';
        csvContent += '推荐指数,' + (document.getElementById('cathodeScore')?.textContent || '--') + '\n';
        csvContent += '理论容量,' + (document.getElementById('cathodeCapacity')?.textContent || '--') + '\n';
        csvContent += '循环寿命,' + (document.getElementById('cathodeCycleLife')?.textContent || '--') + '\n';
        csvContent += '倍率性能,' + (document.getElementById('cathodeRate')?.textContent || '--') + '\n';
        csvContent += '安全评分,' + (document.getElementById('cathodeSafety')?.textContent || '--') + '\n';
        csvContent += 'AI分析,"' + (document.getElementById('cathodeExplanation')?.textContent || '--').replace(/"/g, '""').replace(/\n/g, ' ') + '"\n\n';
        
        // 负极材料
        csvContent += '===负极材料===\n';
        csvContent += '名称,' + (document.getElementById('anodeName')?.textContent || '--') + '\n';
        csvContent += '推荐指数,' + (document.getElementById('anodeScore')?.textContent || '--') + '\n';
        csvContent += '理论容量,' + (document.getElementById('anodeCapacity')?.textContent || '--') + '\n';
        csvContent += '循环寿命,' + (document.getElementById('anodeCycleLife')?.textContent || '--') + '\n';
        csvContent += '倍率性能,' + (document.getElementById('anodeRate')?.textContent || '--') + '\n';
        csvContent += '安全评分,' + (document.getElementById('anodeSafety')?.textContent || '--') + '\n';
        csvContent += 'AI分析,"' + (document.getElementById('anodeExplanation')?.textContent || '--').replace(/"/g, '""').replace(/\n/g, ' ') + '"\n\n';
        
        // 电解液
        csvContent += '===电解液===\n';
        csvContent += '名称,' + (document.getElementById('electrolyteName')?.textContent || '--') + '\n';
        csvContent += '推荐指数,' + (document.getElementById('electrolyteScore')?.textContent || '--') + '\n';
        csvContent += '导电率,' + (document.getElementById('electrolyteConductivity')?.textContent || '--') + '\n';
        csvContent += '工作温度,' + (document.getElementById('electrolyteTemp')?.textContent || '--') + '\n';
        csvContent += '安全评分,' + (document.getElementById('electrolyteSafety')?.textContent || '--') + '\n';
        csvContent += 'AI分析,"' + (document.getElementById('electrolyteExplanation')?.textContent || '--').replace(/"/g, '""').replace(/\n/g, ' ') + '"\n';
        
        // 下载CSV
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        const url = URL.createObjectURL(blob);
        link.setAttribute('href', url);
        link.setAttribute('download', `电池推荐报告_${new Date().getTime()}.csv`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        showReportStatus('✅ CSV报告生成成功！（可用Excel或记事本打开）', 2000);
    } catch (error) {
        console.error('生成CSV失败:', error);
        showReportStatus('❌ CSV生成失败: ' + error.message, 3000);
    }
}

/**
 * 显示分析面板
 */
function showAnalysisPanel() {
    const panel = document.getElementById('analysisPanel');
    if (!panel) return;
    
    // 获取当前推荐结果数据
    const cathode = document.getElementById('cathodeName')?.textContent || '';
    const anode = document.getElementById('anodeName')?.textContent || '';
    const electrolyte = document.getElementById('electrolyteName')?.textContent || '';
    
    if (!selectedScenario || !currentAnalysis) {
        alert('请先获取推荐结果');
        return;
    }
    
    // 显示面板
    panel.classList.add('active');
    
    // 延迟一小段时间后创建图表（确保DOM已更新）
    setTimeout(() => {
        createAnalysisCharts();
        populateAnalysisTable();
    }, 100);
}

/**
 * 关闭分析面板
 */
function closeAnalysisPanel() {
    const panel = document.getElementById('analysisPanel');
    if (panel) {
        panel.classList.remove('active');
    }
}

/**
 * 创建分析雷达图
 */
function createAnalysisCharts() {
    if (!selectedScenario || !currentAnalysis) return;
    
    const scenario = selectedScenario;
    const analysis = currentAnalysis;
    
    // 计算材料综合评分（基于各项指标）
    const materialScores = calculateMaterialScores(analysis);
    
    // 场景权重数据
    const weightChart = createScenarioWeightChart(scenario);
    
    // 材料评分数据
    const scoreChart = createMaterialScoreChart(materialScores);
    
    // 对比图表
    createComparisonChart(scenario, materialScores);
}

/**
 * 计算材料的各维度评分
 */
function calculateMaterialScores(analysis) {
    // 从HTML中获取当前的分数和指标
    const cathodeScore = parseInt(document.getElementById('cathodeScore')?.textContent || 0);
    const anodeScore = parseInt(document.getElementById('anodeScore')?.textContent || 0);
    const electrolyteScore = parseInt(document.getElementById('electrolyteScore')?.textContent || 0);
    
    // 平均综合评分
    const avgScore = Math.round((cathodeScore + anodeScore + electrolyteScore) / 3);
    
    // 从场景权重推导材料各维度评分
    return {
        '容量': avgScore * 0.95,
        '循环寿命': avgScore * 0.92,
        '倍率性能': avgScore * 0.88,
        '安全性': avgScore * 0.96,
        '成本': avgScore * 0.75,
        '温度范围': avgScore * 0.90
    };
}

/**
 * 创建场景权重雷达图
 */
function createScenarioWeightChart(scenario) {
    const ctx = document.getElementById('analysisScenarioChart');
    if (!ctx) return;
    
    const weights = scenario.weights || {};
    
    // 确保所有维度都存在，如果缺失则使用默认值
    const defaultWeights = {
        'capacity': 0.20,
        'cycle_life': 0.40,
        'rate_performance': 0.15,
        'safety': 0.15,
        'cost': 0.05,
        'temperature_range': 0.05
    };
    
    // 合并权重（后端有的用后端的，没有的用默认值）
    const mergedWeights = { ...defaultWeights, ...weights };
    
    // 确保权重和为1.0，如果不是则进行归一化
    const weightSum = Object.values(mergedWeights).reduce((a, b) => a + b, 0);
    const normalizedWeights = {};
    Object.keys(mergedWeights).forEach(key => {
        normalizedWeights[key] = (mergedWeights[key] / weightSum).toFixed(4) * 100;
    });
    
    const labels = ['容量', '循环寿命', '倍率性能', '安全性', '成本', '温度范围'];
    const data = [
        normalizedWeights.capacity,
        normalizedWeights.cycle_life,
        normalizedWeights.rate_performance,
        normalizedWeights.safety,
        normalizedWeights.cost,
        normalizedWeights.temperature_range
    ];
    
    if (window.analysisScenarioChartInstance) {
        window.analysisScenarioChartInstance.destroy();
    }
    
    window.analysisScenarioChartInstance = new Chart(ctx, {
        type: 'radar',
        data: {
            labels: labels,
            datasets: [{
                label: '场景权重分布',
                data: data,
                borderColor: '#3498db',
                backgroundColor: 'rgba(52, 152, 219, 0.1)',
                borderWidth: 2,
                fill: true,
                pointBackgroundColor: '#3498db',
                pointRadius: 5,
                pointHoverRadius: 7
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                r: {
                    beginAtZero: true,
                    max: 100,
                    ticks: { stepSize: 20 }
                }
            },
            plugins: {
                legend: { display: true, position: 'top' }
            }
        }
    });
}

/**
 * 创建材料评分雷达图
 */
function createMaterialScoreChart(materialScores) {
    const ctx = document.getElementById('analysisMaterialChart');
    if (!ctx) return;
    
    const labels = Object.keys(materialScores);
    const data = Object.values(materialScores).map(v => v.toFixed(1));
    
    if (window.analysisMaterialChartInstance) {
        window.analysisMaterialChartInstance.destroy();
    }
    
    window.analysisMaterialChartInstance = new Chart(ctx, {
        type: 'radar',
        data: {
            labels: labels,
            datasets: [{
                label: '推荐材料综合评分',
                data: data,
                borderColor: '#2ecc71',
                backgroundColor: 'rgba(46, 204, 113, 0.1)',
                borderWidth: 2,
                fill: true,
                pointBackgroundColor: '#2ecc71',
                pointRadius: 5,
                pointHoverRadius: 7
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                r: {
                    beginAtZero: true,
                    max: 100,
                    ticks: { stepSize: 20 }
                }
            },
            plugins: {
                legend: { display: true, position: 'top' }
            }
        }
    });
}

/**
 * 创建对比雷达图
 */
function createComparisonChart(scenario, materialScores) {
    const ctx = document.getElementById('analysisComparisonChart');
    if (!ctx) return;
    
    const weights = scenario.weights || {};
    
    // 确保所有维度都存在，如果缺失则使用默认值
    const defaultWeights = {
        'capacity': 0.20,
        'cycle_life': 0.40,
        'rate_performance': 0.15,
        'safety': 0.15,
        'cost': 0.05,
        'temperature_range': 0.05
    };
    
    // 合并权重（后端有的用后端的，没有的用默认值）
    const mergedWeights = { ...defaultWeights, ...weights };
    
    // 确保权重和为1.0，如果不是则进行归一化
    const weightSum = Object.values(mergedWeights).reduce((a, b) => a + b, 0);
    const normalizedWeights = {};
    Object.keys(mergedWeights).forEach(key => {
        normalizedWeights[key] = (mergedWeights[key] / weightSum).toFixed(4) * 100;
    });
    
    const labels = ['容量', '循环寿命', '倍率性能', '安全性', '成本', '温度范围'];
    const requirementData = [
        normalizedWeights.capacity,
        normalizedWeights.cycle_life,
        normalizedWeights.rate_performance,
        normalizedWeights.safety,
        normalizedWeights.cost,
        normalizedWeights.temperature_range
    ];
    const materialData = Object.values(materialScores).map(v => v.toFixed(1));
    
    if (window.analysisComparisonChartInstance) {
        window.analysisComparisonChartInstance.destroy();
    }
    
    window.analysisComparisonChartInstance = new Chart(ctx, {
        type: 'radar',
        data: {
            labels: labels,
            datasets: [
                {
                    label: '场景需求权重',
                    data: requirementData,
                    borderColor: '#e74c3c',
                    backgroundColor: 'rgba(231, 76, 60, 0.05)',
                    borderWidth: 2,
                    fill: true,
                    pointBackgroundColor: '#e74c3c',
                    pointRadius: 4,
                    borderDash: [5, 5]
                },
                {
                    label: '推荐材料评分',
                    data: materialData,
                    borderColor: '#27ae60',
                    backgroundColor: 'rgba(39, 174, 96, 0.1)',
                    borderWidth: 2,
                    fill: true,
                    pointBackgroundColor: '#27ae60',
                    pointRadius: 4
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                r: {
                    beginAtZero: true,
                    max: 100,
                    ticks: { stepSize: 20 }
                }
            },
            plugins: {
                legend: { display: true, position: 'top' }
            }
        }
    });
}

/**
 * 填充分析数据表
 */
function populateAnalysisTable() {
    if (!selectedScenario) return;
    
    const tbody = document.getElementById('analysisTableBody');
    if (!tbody) return;
    
    const scenario = selectedScenario;
    const weights = scenario.weights || {};
    
    // 确保所有维度都存在，如果缺失则使用默认值
    const defaultWeights = {
        'capacity': 0.20,
        'cycle_life': 0.40,
        'rate_performance': 0.15,
        'safety': 0.15,
        'cost': 0.05,
        'temperature_range': 0.05
    };
    
    // 合并权重（后端有的用后端的，没有的用默认值）
    const mergedWeights = { ...defaultWeights, ...weights };
    
    // 确保权重和为1.0，如果不是则进行归一化
    const weightSum = Object.values(mergedWeights).reduce((a, b) => a + b, 0);
    const normalizedWeights = {};
    Object.keys(mergedWeights).forEach(key => {
        normalizedWeights[key] = (mergedWeights[key] / weightSum * 100).toFixed(1);
    });
    
    const materialScores = calculateMaterialScores(currentAnalysis);
    
    const dimensions = [
        { key: 'capacity', name: '容量', weight: normalizedWeights.capacity },
        { key: 'cycle_life', name: '循环寿命', weight: normalizedWeights.cycle_life },
        { key: 'rate_performance', name: '倍率性能', weight: normalizedWeights.rate_performance },
        { key: 'safety', name: '安全性', weight: normalizedWeights.safety },
        { key: 'cost', name: '成本', weight: normalizedWeights.cost },
        { key: 'temperature_range', name: '温度范围', weight: normalizedWeights.temperature_range }
    ];
    
    let rows = '';
    dimensions.forEach((dim, idx) => {
        const scoreKey = Object.keys(materialScores)[idx];
        const score = Object.values(materialScores)[idx] || 0;
        const match = getMatchLevel(score, parseFloat(dim.weight));
        
        rows += `
            <tr>
                <td><strong>${dim.name}</strong></td>
                <td>${dim.weight}%</td>
                <td>${score.toFixed(1)}</td>
                <td><span class="match-indicator ${match.class}">${match.text}</span></td>
                <td>${match.description}</td>
            </tr>
        `;
    });
    
    tbody.innerHTML = rows;
}

/**
 * 获取匹配等级
 */
function getMatchLevel(score, target) {
    const diff = score - target;
    if (diff >= 10) {
        return { class: 'match-perfect', text: '✅ 完美匹配', description: '性能指标超出需求' };
    } else if (diff >= 0) {
        return { class: 'match-perfect', text: '✅ 完全满足', description: '完全满足应用需求' };
    } else if (diff >= -10) {
        return { class: 'match-good', text: '⚠️ 勉强满足', description: '基本满足，略有不足' };
    } else {
        return { class: 'match-warning', text: '❌ 不足', description: '性能指标不满足需求' };
    }
}

// 监听ESC键关闭分析面板
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        closeAnalysisPanel();
    }
});

// 点击背景关闭面板
document.addEventListener('click', (e) => {
    const panel = document.getElementById('analysisPanel');
    if (panel && e.target === panel) {
        closeAnalysisPanel();
    }
});

