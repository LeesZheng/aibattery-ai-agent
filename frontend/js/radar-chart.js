/**
 * 雷达图表工具库 - 支持显示场景权重和对比分析
 * 统一标尺系统：所有维度都归一化到 0-100 分制
 */

class RadarChartManager {
    constructor(canvasId) {
        this.canvasId = canvasId;
        this.chart = null;
        
        // 统一的指标维度（所有雷达图都使用这6个维度）
        this.standardLabels = ['💾 容量', '♻️ 循环寿命', '⚡ 倍率性能', '🛡️ 安全性', '💰 成本效益', '🌡️ 温度范围'];
        // 与后端/前端其它分析保持一致：temperature_range
        this.standardLabelKeys = ['capacity', 'cycle_life', 'rate_performance', 'safety', 'cost', 'temperature_range'];
    }

    getPaletteColor(index) {
        // 按“对比顺序”分配颜色：优先用高区分度调色板。
        // 用户一般不会一次对比太多场景，这样能最大化避免颜色相近/重复。
        const paletteHues = [
            210, // 蓝
            0,   // 红
            120, // 绿
            30,  // 橙
            270, // 紫
            165, // 青绿
            330, // 品红
            60,  // 黄
            195, // 蓝绿
            90,  // 黄绿
            240, // 靛蓝
            15   // 橘红
        ];

        const hue = index < paletteHues.length
            ? paletteHues[index]
            : (index * 137.508) % 360; // 超出时用黄金角继续扩展

        return {
            border: `hsl(${hue} 75% 45%)`,
            fill: `hsla(${hue} 75% 45% / 0.12)`
        };
    }

    /**
     * 创建雷达图表 - 统一使用0-100分制
     */
    createChart(labels, datasets, title = "场景权重分析") {
        const ctx = document.getElementById(this.canvasId);
        if (!ctx) {
            console.error(`Canvas ${this.canvasId} not found`);
            return;
        }

        // 销毁之前的图表
        if (this.chart) {
            this.chart.destroy();
        }

        this.chart = new Chart(ctx, {
            type: 'radar',
            data: {
                labels: labels,
                datasets: datasets
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                plugins: {
                    title: {
                        display: true,
                        text: title,
                        font: {
                            size: 16,
                            weight: 'bold'
                        }
                    },
                    legend: {
                        display: Array.isArray(datasets) && datasets.length > 0,
                        position: 'top'
                    }
                },
                scales: {
                    r: {
                        beginAtZero: true,
                        min: 0,
                        max: 100,  // 统一使用 0-100 分制
                        ticks: {
                            stepSize: 20,
                            callback: function(value) {
                                return value;
                            }
                        },
                        grid: {
                            color: 'rgba(200, 200, 200, 0.3)'
                        },
                        pointLabels: {
                            font: {
                                size: 13,
                                weight: 'bold'
                            }
                        }
                    }
                }
            }
        });

        return this.chart;
    }

    /**
     * 权重标准化函数 - 根据权重分布特性重新设计
     * 权重范围通常在 0.05-0.65，直接×100会导致分布过于集中
     * 采用线性缩放：f(x) = 125*x + 13.75，将0.05-0.65映射到20-95
     * 
     * 转换结果：
     * - 0.05 → 20（极低）
     * - 0.10 → 26（低）
     * - 0.15 → 33（较低）
     * - 0.20 → 39（中等）
     * - 0.35 → 57（偏高）
     * - 0.50 → 76（高）
     * - 0.65 → 95（极高）
     */
    normalizeWeight(value) {
        if (!value || value <= 0) return 20;  // 最小为20
        
        // 线性映射公式：f(x) = 125*x + 13.75
        // 这个公式将权重范围从 0-1 映射到 20-138，但限制在100以内
        const mapped = 125 * value + 13.75;
        return Math.max(20, Math.min(mapped, 100));
    }

    /**
     * 将材料指标标准化为0-100分
     */
    normalizeMaterialMetric(value, metricType) {
        // 为每个指标定义标准化范围
        const ranges = {
            'capacity': { max: 250, min: 0 },           // mAh/g
            'cycle_life': { max: 5000, min: 500 },      // 次
            'rate_performance': { max: 100, min: 10 },  // %
            'safety': { max: 5, min: 1 },               // 分数
            'cost': { max: 100, min: 20 },              // 相对成本
            'temperature_range': { max: 60, min: 0 }    // 温度范围宽度
        };

        const range = ranges[metricType];
        if (!range) return 50;

        const normalized = ((value - range.min) / (range.max - range.min)) * 100;
        return Math.max(0, Math.min(100, normalized));
    }

    /**
     * 创建单场景权重雷达图
     */
    createScenarioWeightChart(scenarioName, weights) {
        const data = [
            this.normalizeWeight(weights.capacity || 0),
            this.normalizeWeight(weights.cycle_life || 0),
            this.normalizeWeight(weights.rate_performance || 0),
            this.normalizeWeight(weights.safety || 0),
            this.normalizeWeight(weights.cost || 0),
            this.normalizeWeight(weights.temperature_range || 0)
        ];

        const datasets = [{
            label: `${scenarioName}需求权重`,
            data: data,
            borderColor: 'rgb(75, 192, 192)',
            backgroundColor: 'rgba(75, 192, 192, 0.15)',
            borderWidth: 3,
            pointRadius: 5,
            pointHoverRadius: 7,
            pointBackgroundColor: 'rgb(75, 192, 192)',
            fill: true
        }];

        return this.createChart(this.standardLabels, datasets, `📊 ${scenarioName} - 需求权重分析（100分制）`);
    }

    /**
     * 创建对比雷达图 - 场景需求 vs 推荐材料（统一标尺）
     */
    createComparisonChart(scenarioName, scenarioWeights, materialMetrics) {
        // 场景需求数据（转为0-100分）
        const scenarioData = [
            this.normalizeWeight(scenarioWeights.capacity || 0),
            this.normalizeWeight(scenarioWeights.cycle_life || 0),
            this.normalizeWeight(scenarioWeights.rate_performance || 0),
            this.normalizeWeight(scenarioWeights.safety || 0),
            this.normalizeWeight(scenarioWeights.cost || 0),
            this.normalizeWeight(scenarioWeights.temperature_range || 0)  // 修复：使用 temperature_range 而不是 temperature
        ];

        // 推荐材料指标数据（标准化到0-100分）
        const materialData = [
            this.normalizeMaterialMetric(materialMetrics.capacity || 100, 'capacity'),
            this.normalizeMaterialMetric(materialMetrics.cycle_life || 2500, 'cycle_life'),
            this.normalizeMaterialMetric(materialMetrics.rate_performance || 50, 'rate_performance'),
            this.normalizeMaterialMetric(materialMetrics.safety_score || 3, 'safety'),
            this.normalizeMaterialMetric(materialMetrics.cost || 50, 'cost'),
            this.normalizeMaterialMetric(materialMetrics.temperature_range || 30, 'temperature_range')
        ];

        const datasets = [
            {
                label: '📋 场景需求',
                data: scenarioData,
                borderColor: 'rgb(255, 99, 132)',
                backgroundColor: 'rgba(255, 99, 132, 0.15)',
                borderWidth: 3,
                pointRadius: 5,
                pointHoverRadius: 7,
                pointBackgroundColor: 'rgb(255, 99, 132)',
                fill: true
            },
            {
                label: '✅ 推荐材料',
                data: materialData,
                borderColor: 'rgb(54, 162, 235)',
                backgroundColor: 'rgba(54, 162, 235, 0.15)',
                borderWidth: 3,
                pointRadius: 5,
                pointHoverRadius: 7,
                pointBackgroundColor: 'rgb(54, 162, 235)',
                fill: true
            }
        ];

        return this.createChart(this.standardLabels, datasets, `🎯 ${scenarioName} - 需求vs推荐材料对比（100分制）`);
    }

    /**
     * 创建多场景对比雷达图
     */
    createMultiScenarioChart(scenarios) {
        const datasets = scenarios.map((scenario, index) => {
            const color = this.getPaletteColor(index);
            return ({
            label: scenario.name,
            data: [
                this.normalizeWeight(scenario.weights.capacity || 0),
                this.normalizeWeight(scenario.weights.cycle_life || 0),
                this.normalizeWeight(scenario.weights.rate_performance || 0),
                this.normalizeWeight(scenario.weights.safety || 0),
                this.normalizeWeight(scenario.weights.cost || 0),
                this.normalizeWeight(scenario.weights.temperature_range || 0)
            ],
            borderColor: color.border,
            backgroundColor: color.fill,
            borderWidth: 2,
            pointRadius: 3,
            pointHoverRadius: 5,
            fill: true
        });
        });

        return this.createChart(this.standardLabels, datasets, '📊 多场景权重对比分析（100分制）');
    }
}

/**
 * 场景权重热力图展示
 */
class ScenarioHeatmapManager {
    /**
     * 生成权重热力表
     */
    static createHeatmapHTML(scenarios) {
        // 与雷达分析/后端权重维度保持一致（含温度范围）
        const metrics = ['容量', '循环寿命', '倍率性能', '安全性', '成本', '温度范围'];
        const metricKeys = ['capacity', 'cycle_life', 'rate_performance', 'safety', 'cost', 'temperature_range'];

        let html = '<table class="heatmap-table" style="width:100%; border-collapse: collapse; font-size: 12px;">';
        
        // 表头
        html += '<tr><th style="border: 1px solid #ccc; padding: 8px;">场景</th>';
        metrics.forEach(metric => {
            html += `<th style="border: 1px solid #ccc; padding: 8px; text-align: center;">${metric}</th>`;
        });
        html += '</tr>';

        // 数据行（行可点击，用于选择加入雷达图）
        scenarios.forEach(scenario => {
            const rawName = String(scenario.name || '');
            const safeName = rawName.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
            const encodedName = encodeURIComponent(rawName);
            html += `<tr class="heatmap-row" data-scenario-name="${encodedName}"><td style="border: 1px solid #ccc; padding: 8px; font-weight: bold; background: #f9f9f9; cursor: pointer;">${safeName}</td>`;
            
            metricKeys.forEach(key => {
                const value = scenario.weights[key] || 0;
                const intensity = Math.round(value * 255);
                const bgColor = `rgba(100, 150, 255, ${value})`;
                
                html += `<td style="border: 1px solid #ccc; padding: 8px; text-align: center; background-color: ${bgColor}; color: ${value > 0.5 ? 'white' : 'black'}; font-weight: bold;">`;
                html += `${(value * 100).toFixed(0)}%</td>`;
            });
            
            html += '</tr>';
        });

        html += '</table>';
        return html;
    }
}

/**
 * 权重设置表单生成器
 */
class WeightSettingForm {
    /**
     * 生成权重调整表单
     */
    static createWeightForm(initialWeights = {}) {
        const html = `
        <div class="weight-form" style="background: #f9f9f9; padding: 15px; border-radius: 5px; margin: 10px 0;">
            <h4>权重配置（总和必须为1.0）</h4>
            <div class="form-group" style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 15px; margin: 10px 0;">
                
                <div>
                    <label>容量 (Capacity): 
                        <input type="range" id="weight-capacity" min="0" max="100" value="${(initialWeights.capacity || 0.2) * 100}" style="width: 100%;">
                        <span id="capacity-value">${(initialWeights.capacity || 0.2).toFixed(2)}</span>
                    </label>
                </div>

                <div>
                    <label>循环寿命 (Cycle Life): 
                        <input type="range" id="weight-cycle_life" min="0" max="100" value="${(initialWeights.cycle_life || 0.25) * 100}" style="width: 100%;">
                        <span id="cycle_life-value">${(initialWeights.cycle_life || 0.25).toFixed(2)}</span>
                    </label>
                </div>

                <div>
                    <label>倍率性能 (Rate): 
                        <input type="range" id="weight-rate_performance" min="0" max="100" value="${(initialWeights.rate_performance || 0.2) * 100}" style="width: 100%;">
                        <span id="rate_performance-value">${(initialWeights.rate_performance || 0.2).toFixed(2)}</span>
                    </label>
                </div>

                <div>
                    <label>安全性 (Safety): 
                        <input type="range" id="weight-safety" min="0" max="100" value="${(initialWeights.safety || 0.25) * 100}" style="width: 100%;">
                        <span id="safety-value">${(initialWeights.safety || 0.25).toFixed(2)}</span>
                    </label>
                </div>

                <div>
                    <label>成本 (Cost): 
                        <input type="range" id="weight-cost" min="0" max="100" value="${(initialWeights.cost || 0.1) * 100}" style="width: 100%;">
                        <span id="cost-value">${(initialWeights.cost || 0.1).toFixed(2)}</span>
                    </label>
                </div>

                <div style="display: flex; align-items: center;">
                    <div style="margin-top: 20px;">
                        <strong>总和: <span id="total-weight">1.00</span></strong>
                    </div>
                </div>

            </div>
        </div>
        `;

        return html;
    }

    /**
     * 获取表单中的权重值
     */
    static getWeights() {
        const capacity = parseFloat(document.getElementById('weight-capacity')?.value || 20) / 100;
        const cycle_life = parseFloat(document.getElementById('weight-cycle_life')?.value || 25) / 100;
        const rate_performance = parseFloat(document.getElementById('weight-rate_performance')?.value || 20) / 100;
        const safety = parseFloat(document.getElementById('weight-safety')?.value || 25) / 100;
        const cost = parseFloat(document.getElementById('weight-cost')?.value || 10) / 100;

        return {
            capacity,
            cycle_life,
            rate_performance,
            safety,
            cost
        };
    }

    /**
     * 绑定权重更新事件
     */
    static bindWeightUpdates() {
        const inputs = ['capacity', 'cycle_life', 'rate_performance', 'safety', 'cost'];
        
        inputs.forEach(key => {
            const input = document.getElementById(`weight-${key}`);
            if (input) {
                input.addEventListener('input', () => {
                    const value = (parseFloat(input.value) / 100).toFixed(2);
                    document.getElementById(`${key}-value`).textContent = value;
                    
                    // 更新总和显示
                    const weights = WeightSettingForm.getWeights();
                    const total = Object.values(weights).reduce((a, b) => a + b, 0);
                    document.getElementById('total-weight').textContent = total.toFixed(2);
                    document.getElementById('total-weight').style.color = 
                        Math.abs(total - 1.0) < 0.01 ? 'green' : 'red';
                });
            }
        });
    }
}
