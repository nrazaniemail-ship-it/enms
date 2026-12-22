from app.process_templates import load_template


def test_hot_plate_mill_template_is_consistent():
    t = load_template("hot_plate_mill")
    assert t.status == "hypothesis"
    assert {s["code"] for s in t.seus} >= {"SEU_FURNACE_GAS", "SEU_MILL_DRIVES"}
    assert any(e["kind"] == "model" for e in t.enpis)


def test_boundary_is_plate_mill_only():
    assert load_template("hot_plate_mill").boundary["gas_meter_scope"] == "plate_mill_only"
