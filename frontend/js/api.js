/**
 * API 客户端
 */

// 自动检测 API 地址，开发环境使用 127.0.0.1:8003，生产环境使用相同的域名
const API_BASE_URL = window.location.origin + '/api';

class BatteryAPI {
    static async recommend(applicationScenario, poleType, requirements = {}) {
        const response = await fetch(`${API_BASE_URL}/battery/recommend`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                application_scenario: applicationScenario,
                pole_type: poleType,
                requirements: requirements
            })
        });

        if (!response.ok) {
            throw new Error(`API Error: ${response.statusText}`);
        }

        return await response.json();
    }

    // 新增: 使用 Deepseek AI 推荐
    static async recommendAI(applicationScenario, poleType, requirements = {}) {
        const response = await fetch(`${API_BASE_URL}/battery/recommend-ai`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                application_scenario: applicationScenario,
                pole_type: poleType,
                requirements: requirements
            })
        });

        if (!response.ok) {
            throw new Error(`AI API Error: ${response.statusText}`);
        }

        return await response.json();
    }

    // 新增: 基于场景推荐正极+负极+电解液组合
    static async recommendScenario(applicationScenario) {
        const response = await fetch(`${API_BASE_URL}/battery/recommend-scenario`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                application_scenario: applicationScenario
            })
        });

        if (!response.ok) {
            throw new Error(`Scenario API Error: ${response.statusText}`);
        }

        return await response.json();
    }

    // 新增: 基于场景的 AI 推荐
    static async recommendScenarioAI(applicationScenario) {
        const response = await fetch(`${API_BASE_URL}/battery/recommend-scenario-ai`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                application_scenario: applicationScenario
            })
        });

        if (!response.ok) {
            throw new Error(`Scenario AI API Error: ${response.statusText}`);
        }

        return await response.json();
    }

    static async getMaterials(poleType) {
        const response = await fetch(`${API_BASE_URL}/battery/materials/${poleType}`);
        
        if (!response.ok) {
            throw new Error(`API Error: ${response.statusText}`);
        }

        return await response.json();
    }

    static async getScenarios() {
        const response = await fetch(`${API_BASE_URL}/battery/scenarios`);
        
        if (!response.ok) {
            throw new Error(`API Error: ${response.statusText}`);
        }

        return await response.json();
    }

    static async healthCheck() {
        try {
            const response = await fetch(`http://localhost:8000/health`);
            return response.ok;
        } catch (error) {
            return false;
        }
    }
}
