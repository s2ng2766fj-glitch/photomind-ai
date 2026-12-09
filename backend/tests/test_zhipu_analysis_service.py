import asyncio
import json
from base64 import b64decode, b64encode

import httpx2
import pytest

from app.core.config import Settings
from app.core.errors import PublicAPIError
from app.services.image_analysis import analyze_image_bytes, prepare_vision_image
from app.services.zhipu_analysis import MAX_JPEG_BYTES, ZhipuAnalysisService
from tests.ai_factory import make_ai_analysis
from tests.image_factory import make_image_bytes

SECRET = "test-key-never-returned"


@pytest.fixture
def photo():
    source = make_image_bytes("JPEG")
    metrics = analyze_image_bytes(source, filename="private.jpg", declared_content_type="image/jpeg")
    return prepare_vision_image(source), metrics


def service(handler, **settings):
    return ZhipuAnalysisService(
        Settings.model_validate({
            "zhipu_live_api_enabled": True, "zhipu_api_key": SECRET, **settings,
        }),
        transport=httpx2.MockTransport(handler),
    )


def run(provider, photo):
    return asyncio.run(provider.analyze(image_bytes=photo[0], metrics=photo[1]))


def completed(content, finish="stop"):
    return httpx2.Response(200, json={
        "model": "glm-4.6v-flash",
        "choices": [{"message": {"content": content}, "finish_reason": finish}],
    })


def test_vision_request_and_valid_response(photo):
    expected = make_ai_analysis()

    def handler(request):
        assert request.method == "POST"
        assert str(request.url) == "https://open.bigmodel.cn/api/paas/v4/chat/completions"
        assert request.headers["Authorization"] == f"Bearer {SECRET}"
        payload = json.loads(request.content)
        assert payload["model"] == "glm-4.6v-flash"
        assert "response_format" not in payload
        image, text = payload["messages"][0]["content"]
        assert image["type"] == "image_url"
        assert b64decode(image["image_url"]["url"], validate=True) == photo[0]
        assert "白平衡" in text["text"]
        assert "histogram_summary" in text["text"]
        assert '"exif"' in text["text"]
        assert "private.jpg" not in text["text"]
        return completed(expected.model_dump_json())

    result = run(service(handler), photo)
    assert result.analysis == expected
    assert result.model == "glm-4.6v-flash"
    assert result.elapsed_ms >= 0


@pytest.mark.parametrize("wrapper", [
    "{}", "```json\n{}\n```", "```\n{}\n```",
    "以下是摄影分析：\n{}\n以上仅供参考。", "\ufeff  {} \n",
])
def test_accepts_one_complete_json_object_with_wrappers(wrapper, photo):
    expected = make_ai_analysis()
    content = wrapper.format(expected.model_dump_json())
    assert run(service(lambda _: completed(content)), photo).analysis == expected


def test_missing_optional_lists_do_not_invent_observations(photo):
    data = make_ai_analysis().model_dump()
    del data["scene"]["uncertainty_note"]
    for section, keys in {
        "composition": ["strengths", "issues", "suggestions"],
        "lighting": ["observations", "suggestions"],
        "color_analysis": ["observations"],
        "photography_style": ["characteristics"],
        "overall_review": ["strengths", "weaknesses", "final_advice"],
    }.items():
        for key in keys:
            del data[section][key]
    result = run(service(lambda _: completed(json.dumps(data))), photo).analysis
    assert result.scene.uncertainty_note is None
    assert result.composition.suggestions == []
    assert result.overall_review.strengths == []
    assert result.lighting.observations == []


def test_whitespace_and_open_vocabulary_are_normalized_without_invented_enums(photo):
    data = make_ai_analysis().model_dump()
    data["scene"]["category"] = "  无法确定的场景类别  "
    data["scene"]["uncertainty_note"] = "  "
    data["scene"]["main_subjects"] = ["  蓝色主体  "]
    data["color_analysis"]["color_temperature"] = "暂时无法判断"
    result = run(service(lambda _: completed(json.dumps(data))), photo).analysis
    assert result.scene.category == "无法确定的场景类别"
    assert result.scene.main_subjects == ["蓝色主体"]
    assert result.scene.uncertainty_note is None


@pytest.mark.parametrize("case", [
    "required_missing", "section_missing", "numeric_text", "string_list",
    "null_required", "empty_text", "unknown_enum_field", "bad_suggestion",
])
def test_unrecoverable_field_errors_remain_failures(case, photo, caplog):
    data = make_ai_analysis().model_dump()
    if case == "required_missing":
        del data["scene"]["description"]
    elif case == "section_missing":
        del data["lighting"]
    elif case == "numeric_text":
        data["color_analysis"]["color_temperature"] = 5500
    elif case == "string_list":
        data["scene"]["main_subjects"] = "蓝色主体"
    elif case == "null_required":
        data["composition"]["summary"] = None
    elif case == "empty_text":
        data["composition"]["summary"] = "  "
    elif case == "unknown_enum_field":
        data["analysis_status"] = "success"
    else:
        data["overall_review"]["final_advice"] = [{"problem": "问题"}]
    with pytest.raises(PublicAPIError) as raised:
        run(service(lambda _: completed(json.dumps(data))), photo)
    assert raised.value.code == "zhipu_invalid_structure"
    assert '"errors"' in caplog.text
    assert '"response_content_length"' in caplog.text


@pytest.mark.parametrize("case", [
    "empty", "whitespace", "invalid", "array", "multiple", "duplicate", "nan", "truncated",
])
def test_unsafe_json_is_not_repaired(case, photo):
    valid = make_ai_analysis().model_dump_json()
    content = {
        "empty": "", "whitespace": "  ", "invalid": "{not JSON}",
        "array": f"[{valid}]", "multiple": valid + valid,
        "duplicate": valid[:-1] + ', "scene": {}}',
        "nan": valid[:-1] + ', "score": NaN}', "truncated": valid[:-1],
    }[case]
    with pytest.raises(PublicAPIError) as raised:
        run(service(lambda _: completed(content)), photo)
    assert raised.value.code == "zhipu_invalid_structure"


def test_validation_diagnostics_contain_paths_types_but_no_model_values(photo, caplog):
    data = make_ai_analysis().model_dump()
    data["scene"]["description"] = {SECRET: "private model text"}
    data[SECRET] = "private model text"
    with pytest.raises(PublicAPIError):
        run(service(lambda _: completed(json.dumps(data))), photo)
    assert '"scene", "description"' in caplog.text
    assert "string_type" in caplog.text
    assert "extra_forbidden" in caplog.text
    assert SECRET not in caplog.text
    assert "private model text" not in caplog.text


@pytest.mark.parametrize(("status", "code", "public_status", "category"), [
    (401, "1002", 503, "invalid_api_key"),
    (403, "", 503, "access_denied"),
    (400, "1211", 503, "model_unavailable"),
    (400, "1301", 422, "refused"),
    (429, "1113", 503, "account_unavailable"),
    (429, "1302", 429, "rate_limited"),
    (429, "1305", 429, "capacity_limited"),
    (429, "1308", 429, "quota_exceeded"),
    (429, "unknown", 429, "request_restricted"),
    (500, "", 502, "upstream_error"),
])
def test_maps_provider_errors_without_leaking_data(status, code, public_status, category, photo, caplog):
    provider = service(lambda _: httpx2.Response(status, json={
        "error": {"code": code, "message": SECRET},
    }))
    with pytest.raises(PublicAPIError) as raised:
        run(provider, photo)
    assert (raised.value.status_code, raised.value.code) == (public_status, f"zhipu_{category}")
    assert SECRET not in str(raised.value)
    assert SECRET not in caplog.text


@pytest.mark.parametrize(("content", "finish", "category"), [
    ("plain prose", "stop", "invalid_structure"),
    ('{"scene": {}}', "stop", "invalid_structure"),
    ("{}", "length", "incomplete_response"),
    (None, "sensitive", "refused"),
])
def test_rejects_invalid_or_incomplete_analysis(content, finish, category, photo):
    with pytest.raises(PublicAPIError) as raised:
        run(service(lambda _: completed(content, finish)), photo)
    assert raised.value.code == f"zhipu_{category}"


def test_rejects_unexpected_parameter_fields(photo):
    payload = make_ai_analysis().model_dump()
    payload["overall_review"]["lightroom_parameters"] = {"exposure": 5}
    with pytest.raises(PublicAPIError) as raised:
        run(service(lambda _: completed(json.dumps(payload))), photo)
    assert raised.value.code == "zhipu_invalid_structure"


@pytest.mark.parametrize(("failure", "category"), [
    (httpx2.ReadTimeout(SECRET), "timeout"),
    (httpx2.ConnectError(SECRET), "upstream_error"),
])
def test_transport_errors(failure, category, photo):
    def handler(_):
        raise failure

    with pytest.raises(PublicAPIError) as raised:
        run(service(handler), photo)
    assert raised.value.code == f"zhipu_{category}"
    assert SECRET not in str(raised.value)


@pytest.mark.parametrize(("settings", "category"), [
    ({"zhipu_live_api_enabled": False}, "live_api_disabled"),
    ({"zhipu_api_key": None}, "not_configured"),
    ({"zhipu_api_key": "replace_with_your_zhipu_api_key"}, "not_configured"),
])
def test_requires_explicit_enable_and_key(settings, category, photo):
    def handler(_):
        pytest.fail("disabled provider must not send a request")

    with pytest.raises(PublicAPIError) as raised:
        run(service(handler, **settings), photo)
    assert raised.value.code == f"zhipu_{category}"


def test_rejects_oversized_inline_image_before_transport(photo):
    def handler(_):
        pytest.fail("oversized image must not be sent")

    with pytest.raises(PublicAPIError) as raised:
        run(service(handler), (b"x" * (MAX_JPEG_BYTES + 1), photo[1]))
    assert raised.value.status_code == 413


def test_configured_model_and_complete_endpoint(photo):
    def handler(request):
        assert str(request.url) == "https://open.bigmodel.cn/api/paas/v4/chat/completions"
        assert json.loads(request.content)["model"] == "configured-vision-model"
        result = completed(make_ai_analysis().model_dump_json()).json()
        result.pop("model")
        return httpx2.Response(200, json=result)

    result = run(service(
        handler,
        zhipu_model="configured-vision-model",
        zhipu_base_url="https://open.bigmodel.cn/api/paas/v4/chat/completions",
    ), photo)
    assert result.model == "configured-vision-model"


def test_upstream_diagnostics_redact_sensitive_content(photo, caplog):
    def handler(request):
        payload = json.loads(request.content)
        image, text = payload["messages"][0]["content"]
        return httpx2.Response(429, headers={"x-request-id": "diagnostic-request-123"}, json={
            "error": {"code": "1302", "message": (
                f"Rate limit. {SECRET} Bearer another-secret "
                + image["image_url"]["url"] + " " + text["text"]
            )},
        })

    with pytest.raises(PublicAPIError):
        run(service(handler), photo)
    record = next(record for record in caplog.records if "Zhipu upstream error" in record.message)
    details = json.loads(record.message.removeprefix("Zhipu upstream error "))
    assert details["http_status"] == 429
    assert details["code"] == "1302"
    assert details["request_id"] == "diagnostic-request-123"
    assert details["elapsed_ms"] >= 0
    assert "Rate limit." in details["message"]
    assert SECRET not in caplog.text
    assert "another-secret" not in caplog.text
    assert "JSON Schema" not in caplog.text
    assert b64encode(photo[0]).decode("ascii") not in caplog.text


def test_malformed_error_body_does_not_break_diagnostics(photo, caplog):
    with pytest.raises(PublicAPIError) as raised:
        run(service(lambda _: httpx2.Response(429, text="not JSON")), photo)
    assert raised.value.code == "zhipu_request_restricted"
    assert '"code": null' in caplog.text


def test_invalid_structure_records_response_metadata_without_model_content(photo, caplog):
    response = completed("private image description that is not JSON")
    response.headers["x-request-id"] = "structure-request-123"
    with pytest.raises(PublicAPIError):
        run(service(lambda _: response), photo)
    assert '"http_status": 200' in caplog.text
    assert '"request_id": "structure-request-123"' in caplog.text
    assert "private image description" not in caplog.text
