from app.enms import ISO_50001_CLAUSES, load_plan


def test_every_iso_clause_is_assigned_to_exactly_one_phase():
    plan = load_plan()
    seen = [c for p in plan.phases for c in p.clauses]
    assert sorted(seen) == sorted(ISO_50001_CLAUSES)
    assert len(seen) == len(set(seen))


def test_every_phase_has_exit_gate_and_economic_hook():
    for p in load_plan().phases:
        assert p.exit_gate and p.economic_hook and p.owner_roles


def test_phases_are_ordered_in_time():
    starts = [p.months[0] for p in load_plan().phases]
    assert starts == sorted(starts)
