"""Uji pemetaan Overture v2.0.0 (taxonomy/basic_category) tanpa dependensi berat: hanya classify."""
from bumi_pipeline import classify as C

K = C.overture_place_kind


def _tx(*hier, alternates=None):
    return {"primary": hier[-1], "hierarchy": list(hier), "alternates": alternates}


def test_spbu_only_gas_station_not_other_fueling():
    gas = _tx("travel_and_transportation", "automotive_and_ground_transport", "fueling_station", "gas_station")
    assert K(gas, "gas_station") == "spbu"
    truck = _tx(*gas["hierarchy"], "truck_gas_station")  # anak gas_station tetap spbu lewat hierarchy
    assert K(truck) == "spbu"
    ev = _tx("travel_and_transportation", "automotive_and_ground_transport", "fueling_station", "ev_charging_station")
    assert K(ev) == "lainnya"  # induk fueling_station sengaja tidak dipetakan


def test_leaf_wins_over_root():
    # market berada di bawah shopping (toko), tetapi daun lebih spesifik: pasar
    assert K(_tx("shopping", "market", "farmers_market")) == "pasar"
    assert K(_tx("shopping", "specialty_store", "pharmacy")) == "toko"
    assert K(_tx("shopping", "food_and_beverage_store", "grocery_store")) == "toko"


def test_worship_hospital_school_campus():
    mosque = _tx("cultural_and_historic", "religious_organization", "place_of_worship", "any_leaf_not_in_table")
    assert K(mosque) == "ibadah"
    assert K(_tx("health_care", "hospital"), "hospital") == "rs"
    assert K(_tx("health_care", "dentist")) == "lainnya"
    assert K(_tx("education", "school")) == "sekolah"
    assert K(_tx("education", "school", "college_university"), "college_university") == "kampus"


def test_food_bank_park_office():
    assert K(_tx("food_and_drink", "restaurant")) == "resto"
    assert K(_tx("food_and_drink", "beverage_shop", "coffee_shop")) == "resto"
    assert K(None, "bank") == "bank" and K(None, "atm") == "bank"
    assert K(None, "park") == "taman"
    assert K(None, "post_office") == "kantor"


def test_exact_slug_not_substring():
    # aturan lama memakai substring: "port" mencocokkan "sports_club" -> pelabuhan. Sekarang harus lainnya.
    assert K(_tx("sports_and_recreation", "sports_club")) == "lainnya"
    assert K(_tx("arts_and_entertainment", "museum"), "museum") == "lainnya"


def test_missing_or_empty_inputs_give_lainnya():
    assert K() == "lainnya" and K(None, None) == "lainnya" and K({}, "") == "lainnya"
    assert K({"primary": None, "hierarchy": None, "alternates": None}, None) == "lainnya"


def test_table_values_are_valid_kinds_and_16_kinds():
    assert len(C.POI_KINDS) == 16 and len(set(C.POI_KINDS)) == 16
    assert set(C.OVERTURE_PLACE_KIND_BY_SLUG.values()) <= set(C.POI_KINDS)


def test_building_use_class_then_subtype():
    u = C.overture_building_use
    assert u("church", "religious") == "worship" and u(None, "religious") == "worship"
    assert u("mosque", None) == "worship"
    assert u("shelter", "civic") == "other"  # kelas baru 2026-09-23: halte/bangunan kecil, bukan kantor
    assert u("shed", "outbuilding") == "other" and u(None, None) == "other"
    assert u("garage", "residential") == "house"
    assert u("hospital", "medical") == "office"


def test_roof_values_of_overture_v2():
    overture_v2 = ["dome", "flat", "gabled", "gambrel", "half_hipped", "hipped", "mansard", "onion",
                   "pyramidal", "round", "saltbox", "sawtooth", "skillion", "spherical"]
    assert all(v in C.ROOF_MAP for v in overture_v2)
    assert set(C.ROOF_MAP.values()) <= {"gable", "hip", "flat", "none"}
    assert C.building_attrs("house", None, None, "half_hipped", True)[2] == "hip"
    assert C.building_attrs("house", None, None, "half-hipped", True)[2] == "hip"  # ejaan OSM
