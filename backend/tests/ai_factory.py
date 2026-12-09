from app.schemas.ai_analysis import AIPhotographyAnalysis


def make_ai_analysis() -> AIPhotographyAnalysis:
    suggestion = {
        "problem": "主体与背景的亮部距离较近",
        "recommendation": "拍摄时轻微向左移动机位，让主体轮廓避开背景亮部",
        "reason": "更清晰的明暗分离有助于稳定视觉重心",
    }
    return AIPhotographyAnalysis.model_validate(
        {
            "scene": {
                "category": "静物摄影",
                "description": "一个蓝色主体位于中性背景前，环境信息较少。",
                "main_subjects": ["蓝色主体"],
                "uncertainty_note": None,
            },
            "composition": {
                "summary": "主体位于画面中心附近，视觉关系简洁。",
                "strengths": ["主体明确"],
                "issues": ["背景分离可以更清晰"],
                "suggestions": [suggestion],
            },
            "lighting": {
                "summary": "光线较均匀，明暗跨度温和。",
                "observations": ["主体没有明显高光溢出"],
                "suggestions": [],
            },
            "color_analysis": {
                "summary": "画面以低饱和蓝色为主。",
                "dominant_colors": ["蓝色", "灰色"],
                "color_temperature": "中性偏冷",
                "observations": ["色彩关系克制"],
            },
            "photography_style": {
                "style": "极简静物",
                "characteristics": ["元素少", "背景简洁"],
                "possible_intent": "可能希望突出主体形状与色彩。",
            },
            "overall_review": {
                "title": "克制的主体表达",
                "summary": "主体明确，画面关系简洁。",
                "strengths": ["信息集中"],
                "weaknesses": ["主体和背景分离仍可加强"],
                "final_advice": [suggestion],
            },
        }
    )
