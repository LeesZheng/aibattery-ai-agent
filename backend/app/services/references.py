"""Reference metadata service for battery-material recommendation evidence."""

from typing import Dict, List


class ReferencesService:
    """Small public reference database used by the demo API.

    The original working folder contained internal collection notes. This public
    version keeps neutral source metadata only and removes personal collector
    names or private spreadsheet references.
    """

    REFERENCES_DATABASE = [
        {
            "title": "The Rise and Limitations of Hybrid Supercapacitors for AI Datacenters",
            "authors": "Ulibas, O.",
            "source": "IEEE Power Electronics Magazine",
            "category": "application",
            "year": 2024,
            "doi": "10.1109/MPEL.2024.3500889",
            "description": "Discusses power-density, thermal-management and reliability challenges for AI data-center backup energy systems.",
        },
        {
            "title": "Smart Lithium-Ion Battery Monitoring in Electric Vehicles: An AI-Empowered Digital Twin Approach",
            "authors": "Pooyandeh, M.; Sohn, I.",
            "source": "Mathematics",
            "category": "application",
            "year": 2023,
            "doi": "10.3390/math11234865",
            "description": "Uses AI-enabled digital twins to monitor battery state of health, state of charge and performance degradation.",
        },
        {
            "title": "Nickel-rich and cobalt-free layered oxide cathodes for lithium ion batteries",
            "authors": "Review article",
            "source": "Cathode-material literature survey",
            "category": "cathode",
            "year": 2024,
            "description": "Summarizes stability and cycle-performance considerations for nickel-rich cobalt-free cathode materials.",
        },
        {
            "title": "Electroactivity of natural and synthetic triphylite",
            "authors": "Foundational LFP study",
            "source": "Cathode-material literature survey",
            "category": "cathode",
            "year": 2024,
            "description": "Provides context for lithium iron phosphate cathode chemistry and cycle-life behavior.",
        },
        {
            "title": "Si/C Composites as Negative Electrode Materials for Lithium-Ion Batteries",
            "authors": "Zhang, Y.; Zhu, Y.; Fu, L.; et al.",
            "source": "Anode-material literature survey",
            "category": "anode",
            "year": 2017,
            "description": "Discusses silicon-carbon composite anodes, including high-capacity behavior and volume-expansion challenges.",
        },
        {
            "title": "Graphite and LTO anode comparison for fast-charging scenarios",
            "authors": "Technical survey",
            "source": "Anode-material literature survey",
            "category": "anode",
            "year": 2024,
            "description": "Compares graphite and lithium titanate anodes for cycle life, safety and fast-charge suitability.",
        },
        {
            "title": "Electrolyte design for low-temperature and rapid-charging lithium batteries",
            "authors": "Technical survey",
            "source": "Electrolyte literature survey",
            "category": "electrolyte",
            "year": 2024,
            "description": "Summarizes electrolyte conductivity, low-temperature behavior, fast-charge support and safety considerations.",
        },
        {
            "title": "Electrolyte additives and SEI optimization",
            "authors": "Technical survey",
            "source": "Electrolyte literature survey",
            "category": "electrolyte",
            "year": 2024,
            "description": "Covers additive strategies for stabilizing the electrode-electrolyte interface and improving cycle life.",
        },
    ]

    @staticmethod
    def get_all_references() -> Dict:
        statistics = {
            "total": len(ReferencesService.REFERENCES_DATABASE),
            "cathode": len([r for r in ReferencesService.REFERENCES_DATABASE if r["category"] == "cathode"]),
            "anode": len([r for r in ReferencesService.REFERENCES_DATABASE if r["category"] == "anode"]),
            "electrolyte": len([r for r in ReferencesService.REFERENCES_DATABASE if r["category"] == "electrolyte"]),
            "application": len([r for r in ReferencesService.REFERENCES_DATABASE if r["category"] == "application"]),
        }

        return {
            "references": ReferencesService.REFERENCES_DATABASE,
            "statistics": statistics,
        }

    @staticmethod
    def get_references_by_category(category: str) -> List[Dict]:
        return [r for r in ReferencesService.REFERENCES_DATABASE if r["category"] == category]

    @staticmethod
    def search_references(keyword: str) -> List[Dict]:
        keyword = keyword.lower()
        results = []
        for ref in ReferencesService.REFERENCES_DATABASE:
            if (
                keyword in ref.get("title", "").lower()
                or keyword in ref.get("authors", "").lower()
                or keyword in ref.get("source", "").lower()
                or keyword in ref.get("description", "").lower()
            ):
                results.append(ref)
        return results
