"""
基于应用场景的综合推荐服务 - 推荐正极、负极、电解液组合
包含从 Week 1 Database 提取的研究数据
"""
from typing import Dict, List, Optional


class ScenarioRecommenderService:
    """场景综合推荐引擎"""
    
    # === 正极材料数据库 ===
    CATHODE_MATERIALS = {
        "LCO": {
            "name": "钴酸锂 (LCO)",
            "theoretical_capacity": 140.0,
            "voltage": 4.0,
            "cycle_life": 1000,
            "rate_performance": 90,
            "temperature_range": "-20~60℃",
            "safety_score": 2.0,
            "cost": 120,
            "unsuitable_scenarios": ["地下采矿车"]  # 安全性太低
        },
        "NMM": {
            "name": "三元材料 (NMM)",
            "theoretical_capacity": 198.0,
            "voltage": 3.7,
            "cycle_life": 200,
            "rate_performance": 90,   # 提高到90（三元材料倍率好）
            "temperature_range": "-20~60℃",
            "safety_score": 2.5,
            "cost": 100,
            "unsuitable_scenarios": ["地下采矿车"]  # 安全性差
        },
        "LFP": {
            "name": "磷酸铁锂 (LFP)",
            "theoretical_capacity": 170.0,
            "voltage": 3.4,
            "cycle_life": 3000,
            "rate_performance": 80,
            "temperature_range": "-30~80℃",
            "safety_score": 4.5,
            "cost": 50,
            "unsuitable_scenarios": []
        },
        "LRMO": {
            "name": "富锂锰基 (LRMO)",
            "theoretical_capacity": 250.0,
            "voltage": 3.7,
            "cycle_life": 300,
            "rate_performance": 60,
            "temperature_range": "-20~60℃",
            "safety_score": 3.5,
            "cost": 90,
            "unsuitable_scenarios": ["地下采矿车"]  # 循环寿命差，安全性一般
        }
    }
    
    # === 负极材料数据库 ===
    ANODE_MATERIALS = {
        "石墨": {
            "name": "天然/人工石墨",
            "theoretical_capacity": 372,
            "voltage": 0.1,
            "cycle_life": 1500,
            "rate_performance": 75,
            "temperature_range": "-20~60℃",
            "safety_score": 4.0,
            "cost": 30,
            "unsuitable_scenarios": []
        },
        "硅碳复合": {
            "name": "硅碳复合负极 (Si-C)",
            "theoretical_capacity": 800,
            "voltage": 0.3,
            "cycle_life": 800,
            "rate_performance": 60,
            "temperature_range": "-10~60℃",
            "safety_score": 3.5,
            "cost": 60,
            "unsuitable_scenarios": []
        },
        "金属锂": {
            "name": "金属锂负极 (Li Metal)",
            "theoretical_capacity": 3860,
            "voltage": 0.0,
            "cycle_life": 500,
            "rate_performance": 90,
            "temperature_range": "-40~40℃",
            "safety_score": 2.0,
            "cost": 150,
            "unsuitable_scenarios": ["地下采矿车", "电网调频"]  # 安全性太低，不适合关键应用
        },
        "钛酸锂": {
            "name": "钛酸锂 (LTO)",
            "theoretical_capacity": 175,
            "voltage": 1.5,
            "cycle_life": 10000,
            "rate_performance": 95,
            "temperature_range": "-30~70℃",
            "safety_score": 5.0,
            "cost": 80,
            "unsuitable_scenarios": []  # 最安全最可靠
        }
    }
    
    # === Electrolyte system database, curated from literature survey notes ===
    # 基于真实的电解液研究数据：Common types, Low temp, Rapid charging, Safety, Electrical conductivity
    ELECTROLYTE_SYSTEMS = {
        "LiPF6_EC_DMC": {
            "name": "LiPF6/EC+DMC（通用标准电解质）",
            "conductivity": 8.2,  # mS/cm @ 25℃
            "temperature_range": "-20~60℃",
            "safety_score": 3.5,
            "ideal_scenarios": ["AI数据中心"],  # 长循环要求
            "cost": 50,
            "description": "业界标准，长循环寿命好，广泛应用于数据中心长期储能"
        },
        "LiPF6_EC_EMC_low_temp": {
            "name": "LiPF6/EC+EMC+低温添加剂（低温优化）",
            "conductivity": 6.8,  # mS/cm @ 25℃，低温下相对较好
            "temperature_range": "-40~50℃",
            "safety_score": 3.0,
            "ideal_scenarios": ["地下采矿车"],  # 恶劣环境
            "cost": 85,
            "description": "添加低温添加剂，改善-40~-20℃的离子传导性，适应地下低温环境"
        },
        "LiPF6_EC_DEC_rapid_charge": {
            "name": "LiPF6/EC+DEC+快充添加剂（快速充电）",
            "conductivity": 10.5,  # mS/cm @ 25℃，高导电性
            "temperature_range": "-10~70℃",
            "safety_score": 3.2,
            "ideal_scenarios": ["eVTOL", "脉冲功率"],  # 高倍率
            "cost": 95,
            "description": "高导电性盐浓度+快充添加剂，支持2C~5C倍率快速充放电，适合eVTOL等高功率应用"
        },
        "LiPF6_carbonate_flame_retardant": {
            "name": "LiPF6/碳酸酯+阻燃添加剂（安全增强）",
            "conductivity": 7.9,  # mS/cm @ 25℃
            "temperature_range": "-20~80℃",
            "safety_score": 4.8,  # 最高安全评分
            "ideal_scenarios": ["地下采矿车"],  # 安全最重要
            "cost": 120,
            "description": "含阻燃剂，提升热稳定性和抗氧化性，减少火灾风险，适合恶劣工业环境"
        },
        "LiPF6_wide_temp_range": {
            "name": "LiPF6/多碳酸酯混合（宽温域）",
            "conductivity": 8.1,  # mS/cm @ 25℃
            "temperature_range": "-50~100℃",
            "safety_score": 3.3,
            "ideal_scenarios": ["电网调频"],  # 长期可靠运行
            "cost": 130,
            "description": "多碳酸酯混合体系，扩展工作温度范围至-50~100℃，适应极端气候电网储能"
        }
    }
    
    # === 场景权重配置 ===
    # 基于 Week 1 Database 研究数据重新设计（v2.0）
    # 更新依据：
    # - 成本权重提升：正极材料成本差异2-3x（LCO钴成本高，LFP成本低）
    # - 温度权重调整：负极性能在极限温度下严重衰减（石墨-20°C保持率仅65%，LTO耐宽温）
    SCENARIO_WEIGHTS = {
        "AI数据中心": {
            "capacity": 0.15,
            "cycle_life": 0.52,
            "rate_performance": 0.05,
            "safety": 0.10,
            "cost": 0.16,        # 提升：采购百万级电芯，成本优化关键
            "temperature_range": 0.02  # 机房环境控制
        },
        "eVTOL": {
            "capacity": 0.17,
            "cycle_life": 0.05,
            "rate_performance": 0.17,
            "safety": 0.05,
            "cost": 0.12,        # 提升：避免钴材料成本
            "temperature_range": 0.44  # 严苛：高空-40°C极限环境（文献：石墨失效，需LTO）
        },
        "电网调频": {
            "capacity": 0.08,
            "cycle_life": 0.32,
            "rate_performance": 0.10,
            "safety": 0.30,
            "cost": 0.20,        # 提升：大规模部署，成本驱动型
            "temperature_range": 0.00  # 四季60°C温差已被其他维度覆盖
        },
        "脉冲功率": {
            "capacity": 0.10,
            "cycle_life": 0.05,
            "rate_performance": 0.60,
            "safety": 0.10,
            "cost": 0.05,
            "temperature_range": 0.10  # 环境温度变化
        },
        "地下采矿车": {
            "capacity": 0.08,
            "cycle_life": 0.12,
            "rate_performance": 0.05,
            "safety": 0.56,
            "cost": 0.17,        # 提升：工业应用成本优先
            "temperature_range": 0.02  # 矿下环境恒温
        },
        "电动汽车": {
            "capacity": 0.36,
            "cycle_life": 0.22,
            "rate_performance": 0.16,
            "safety": 0.12,
            "cost": 0.10,
            "temperature_range": 0.04
        },
        "无人机": {
            "capacity": 0.35,
            "cycle_life": 0.08,
            "rate_performance": 0.25,
            "safety": 0.08,
            "cost": 0.08,
            "temperature_range": 0.16  # 高空环境
        },
        "可穿戴设备": {
            "capacity": 0.42,
            "cycle_life": 0.12,
            "rate_performance": 0.10,
            "safety": 0.18,
            "cost": 0.12,
            "temperature_range": 0.06
        },
        "储能电站": {
            "capacity": 0.18,
            "cycle_life": 0.58,
            "rate_performance": 0.05,
            "safety": 0.08,
            "cost": 0.06,
            "temperature_range": 0.05
        },
        "应急电源": {
            "capacity": 0.24,
            "cycle_life": 0.17,
            "rate_performance": 0.30,
            "safety": 0.17,
            "cost": 0.05,
            "temperature_range": 0.07
        },
        "医疗设备": {
            "capacity": 0.24,
            "cycle_life": 0.27,
            "rate_performance": 0.08,
            "safety": 0.30,
            "cost": 0.05,
            "temperature_range": 0.06
        },
        "轨道交通": {
            "capacity": 0.17,
            "cycle_life": 0.48,
            "rate_performance": 0.12,
            "safety": 0.14,
            "cost": 0.06,
            "temperature_range": 0.03
        },
        "军事应用": {
            "capacity": 0.12,
            "cycle_life": 0.18,
            "rate_performance": 0.40,
            "safety": 0.20,
            "cost": 0.03,
            "temperature_range": 0.07
        },
        "海洋船舶": {
            "capacity": 0.27,
            "cycle_life": 0.32,
            "rate_performance": 0.12,
            "safety": 0.18,
            "cost": 0.05,
            "temperature_range": 0.06
        },
        "光伏储能": {
            "capacity": 0.20,
            "cycle_life": 0.54,
            "rate_performance": 0.05,
            "safety": 0.10,
            "cost": 0.06,
            "temperature_range": 0.05
        },
        "备用电源": {
            "capacity": 0.17,
            "cycle_life": 0.32,
            "rate_performance": 0.21,
            "safety": 0.21,
            "cost": 0.05,
            "temperature_range": 0.04
        }
    }
    
    @staticmethod
    def get_all_scenarios() -> Dict[str, Dict]:
        """获取所有场景及其权重配置"""
        return ScenarioRecommenderService.SCENARIO_WEIGHTS
    
    @staticmethod
    def recommend_scenario_combination(scenario: str) -> Dict:
        """
        基于应用场景推荐正极、负极、电解液的最优组合
        """
        weights = ScenarioRecommenderService.SCENARIO_WEIGHTS.get(
            scenario, 
            {
                "capacity": 0.25,
                "cycle_life": 0.25,
                "rate_performance": 0.25,
                "safety": 0.15,
                "cost": 0.10
            }
        )
        
        # 评分正极材料（考虑不适用场景）
        cathode_scored = []
        for key, material in ScenarioRecommenderService.CATHODE_MATERIALS.items():
            # 如果材料对该场景不适用，应用重惩罚
            score = ScenarioRecommenderService._calculate_material_score(material, weights)
            if scenario in material.get("unsuitable_scenarios", []):
                score *= 0.1  # 降至10%分数（保留以防万一，但几乎不会被选中）
            
            cathode_scored.append({
                "key": key,
                "name": material["name"],
                "score": score,
                "metrics": {
                    "capacity": material["theoretical_capacity"],
                    "voltage": material["voltage"],
                    "cycle_life": material["cycle_life"],
                    "rate_performance": material["rate_performance"],
                    "temperature_range": material["temperature_range"],
                    "safety_score": material["safety_score"]
                },
                "explanation": f"推荐{material['name']}，在{scenario}应用中综合评分{score:.1f}分"
            })
        
        # 评分负极材料（考虑不适用场景）
        anode_scored = []
        for key, material in ScenarioRecommenderService.ANODE_MATERIALS.items():
            # 如果材料对该场景不适用，应用重惩罚
            score = ScenarioRecommenderService._calculate_material_score(material, weights)
            if scenario in material.get("unsuitable_scenarios", []):
                score *= 0.1  # 降至10%分数（保留以防万一，但几乎不会被选中）
            
            anode_scored.append({
                "key": key,
                "name": material["name"],
                "score": score,
                "metrics": {
                    "capacity": material["theoretical_capacity"],
                    "voltage": material["voltage"],
                    "cycle_life": material["cycle_life"],
                    "rate_performance": material["rate_performance"],
                    "temperature_range": material["temperature_range"],
                    "safety_score": material["safety_score"]
                },
                "explanation": f"推荐{material['name']}，在{scenario}应用中综合评分{score:.1f}分"
            })
        
        # 评分电解液系统 (考虑与正负极的匹配度)
        electrolyte_scored = []
        for key, system in ScenarioRecommenderService.ELECTROLYTE_SYSTEMS.items():
            score = ScenarioRecommenderService._calculate_electrolyte_score(system, scenario, weights)
            electrolyte_scored.append({
                "key": key,
                "name": system["name"],
                "score": score,
                "metrics": {
                    "conductivity": system["conductivity"],
                    "temperature_range": system["temperature_range"],
                    "safety_score": system["safety_score"],
                    "compatibility": 85  # 标准兼容性
                },
                "explanation": f"推荐{system['name']}，场景适配度评分{score:.1f}分"
            })
        
        # 排序并选择最佳方案
        cathode_scored.sort(key=lambda x: x["score"], reverse=True)
        anode_scored.sort(key=lambda x: x["score"], reverse=True)
        electrolyte_scored.sort(key=lambda x: x["score"], reverse=True)
        
        return {
            "scenario": scenario,
            "cathode": cathode_scored[0] if cathode_scored else None,
            "anode": anode_scored[0] if anode_scored else None,
            "electrolyte": electrolyte_scored[0] if electrolyte_scored else None,
            "overall_score": round(
                (cathode_scored[0]["score"] + anode_scored[0]["score"] + electrolyte_scored[0]["score"]) / 3,
                2
            ) if all([cathode_scored, anode_scored, electrolyte_scored]) else 0,
            "alternatives": {
                "cathodes": cathode_scored[:2],
                "anodes": anode_scored[:2],
                "electrolytes": electrolyte_scored[:2]
            }
        }
    
    @staticmethod
    def _calculate_material_score(material: Dict, weights: Dict) -> float:
        """
        计算材料评分 - 严格按场景权重计算
        同一材料在不同场景的评分会完全不同
        """
        # 标准化各项指标到0-100分
        capacity_score = min(material["theoretical_capacity"] / 3860, 1.0) * 100
        cycle_score = min(material["cycle_life"] / 10000, 1.0) * 100
        rate_score = material["rate_performance"]
        safety_score = material["safety_score"] * 20  # 0-5 → 0-100
        cost_score = max(0, 100 - material["cost"] / 150 * 100)
        
        # 严格按照权重计算，权重和必须是1.0
        # 如果某个场景对安全要求高（如地下采矿），安全评分会显著影响结果
        score = (
            capacity_score * weights.get("capacity", 0) +
            cycle_score * weights.get("cycle_life", 0) +
            rate_score * weights.get("rate_performance", 0) +
            safety_score * weights.get("safety", 0) +
            cost_score * weights.get("cost", 0)
        )
        
        return round(score, 2)
    
    @staticmethod
    def _calculate_electrolyte_score(electrolyte: Dict, scenario: str, weights: Dict) -> float:
        """计算电解液评分（考虑场景特定需求）"""
        # 基础分数
        conductivity_norm = min(electrolyte["conductivity"] / 10, 1.0) * 100
        safety_score = electrolyte["safety_score"] * 20
        
        # 场景契合度加分
        scenario_bonus = 0
        if scenario in electrolyte.get("ideal_scenarios", []):
            scenario_bonus = 20  # 为该场景优化的电解液获得额外分数
        
        cost_score = max(0, 100 - electrolyte["cost"] / 150 * 100)
        
        # 场景特定的权重
        if scenario == "AI数据中心":
            # 需要长循环，稳定性重要
            score = (
                conductivity_norm * 0.2 +
                safety_score * 0.3 +
                cost_score * 0.2 +
                scenario_bonus * 0.3
            )
        elif scenario == "eVTOL":
            # 需要高倍率充放电
            score = (
                conductivity_norm * 0.5 +
                safety_score * 0.2 +
                cost_score * 0.1 +
                scenario_bonus * 0.2
            )
        elif scenario == "电网调频":
            # 需要宽温域和长期可靠性
            score = (
                conductivity_norm * 0.25 +
                safety_score * 0.35 +
                cost_score * 0.15 +
                scenario_bonus * 0.25
            )
        elif scenario == "脉冲功率":
            # 需要极高的充放电速度
            score = (
                conductivity_norm * 0.6 +
                safety_score * 0.15 +
                cost_score * 0.1 +
                scenario_bonus * 0.15
            )
        elif scenario == "地下采矿车":
            # 安全和低温性能最重要
            score = (
                conductivity_norm * 0.15 +
                safety_score * 0.55 +
                cost_score * 0.1 +
                scenario_bonus * 0.2
            )
        else:
            # 默认权重
            score = (
                conductivity_norm * weights.get("rate_performance", 0.20) +
                safety_score * weights.get("safety", 0.20) +
                cost_score * weights.get("cost", 0.10) +
                scenario_bonus * 0.30
            )
        
        return round(score, 2)
