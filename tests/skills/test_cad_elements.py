"""The numbers of the cad-modeling skill's mechanical pages agree with each other and with their formulas.

references/elements.md gives starting sizes for bearings, pins, magnets, hinges, rails, flexures, threads and gears;
references/strength.md the material limits and the snap-fit formulas; references/fdm.md the hole convention the
others build on. A model reads one page at a time, so a pocket that is smaller than its bearing, a press fit modelled
looser than a slip fit, or a snap limit above the material's yield strain would be followed as written. These tests
read the pages as text and check the sizes against each other and the formulas against a recomputation. They run
offline with the standard library and pytest.
"""

from __future__ import annotations

import math
import re
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
REFERENCES = REPO_ROOT / "skills" / "public" / "cad-modeling" / "references"


def _read(name: str) -> str:
    return (REFERENCES / name).read_text(encoding="utf-8-sig")


def _flat(name: str) -> str:
    return " ".join(_read(name).split())


ELEMENTS = _read("elements.md")
FLAT = _flat("elements.md")


def _table(text: str, first_header: str) -> list[dict[str, str]]:
    """The markdown table whose header row starts with `first_header`, as one dict per row."""
    lines = text.splitlines()
    start = next(i for i, line in enumerate(lines) if line.startswith(f"| {first_header} |"))
    header = [cell.strip() for cell in lines[start].strip("|").split("|")]
    rows = []
    for line in lines[start + 2 :]:
        if not line.startswith("|"):
            break
        rows.append(dict(zip(header, (cell.strip() for cell in line.strip("|").split("|")))))
    return rows


def _number(cell: str) -> float:
    return float(re.match(r"[\d.]+", cell).group(0))


# ---------------------------------------------------------------- the page itself


def test_the_page_states_formulas_in_plain_text_and_links_its_neighbours():
    # A fenced openscad block would be counted by test_cad_modeling's BODIES-convention check.
    assert "```openscad" not in ELEMENTS
    for page in re.findall(r"`(\w+\.md)`", ELEMENTS):
        assert (REFERENCES / page).is_file(), page


# ---------------------------------------------------------------- holes for metal parts


def _fits() -> dict[str, float]:
    return {row["Fit"].split(":")[0]: float(re.search(r"\+ ([\d.]+)", row["Model the hole at"]).group(1)) for row in _table(ELEMENTS, "Fit")}


def test_a_tighter_fit_is_modelled_with_less_over_size_and_snug_is_fdm_md_s_print_at_size():
    fits = _fits()
    assert list(fits) == ["Press", "Snug", "Slip", "Turning"]
    values = list(fits.values())
    assert values == sorted(values) and len(set(values)) == len(values) and values[0] > 0
    # fdm.md: a hole modelled 0.2 mm over prints at size, which is the snug fit here.
    assert "Model a hole for a metal part 0.2 mm over the size it must have." in _flat("fdm.md")
    assert fits["Snug"] == pytest.approx(0.2)


#: d x D x B of the deep groove ball bearings, from the makers' tables.
BEARINGS = {
    "623": (3, 10, 4),
    "625": (5, 16, 5),
    "608": (8, 22, 7),
    "6800": (10, 19, 5),
    "6000": (10, 26, 8),
}


def test_every_bearing_pocket_is_larger_than_its_ring_and_press_is_tighter_than_slip():
    fits = _fits()
    rows = _table(ELEMENTS, "Bearing")
    assert [row["Bearing"] for row in rows] == list(BEARINGS)
    for row in rows:
        d, outside, width = (_number(row[key]) for key in ("Bore d", "Outside D", "Width B"))
        assert (d, outside, width) == BEARINGS[row["Bearing"]]
        shaft, housing = (
            _number(row["Shaft shoulder Ø"]),
            _number(row["Housing shoulder Ø"]),
        )
        # A shoulder touches only the ring it holds: the shaft's sits on the inner ring, the housing's on the outer.
        assert d < shaft < housing < outside, row
        press, slip = _number(row["Pocket, press"]), _number(row["Pocket, slip"])
        assert outside < press < slip, row
        assert press == pytest.approx(outside + fits["Press"]) and slip == pytest.approx(outside + fits["Slip"]), row


def test_dowel_pins_are_the_iso_8734_series_and_the_magnet_pocket_prints_at_size():
    sizes = re.search(r"ISO 8734 hardened pins come in ([\d., and]+) mm", FLAT).group(1)
    diameters = [float(value) for value in re.findall(r"[\d.]+", sizes)]
    assert diameters == [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 16, 20]
    fits = _fits()
    assert f"press d + {fits['Press']:g}, turning d + {fits['Turning']:g}" in FLAT
    assert "each size + 0.2" in FLAT and "magnet height + 0.2" in FLAT


# ---------------------------------------------------------------- printed joints and fdm.md's gaps


def _fdm_gap(fit: str) -> tuple[float, float]:
    row = next(row for row in _table(_read("fdm.md"), "Fit") if row["Fit"].startswith(fit))
    low, high = re.findall(r"[\d.]+", row["Gap per side"])
    return float(low), float(high)


def test_the_hinge_and_rail_gaps_are_fdm_md_s_and_the_cone_arithmetic_holds():
    low, high = _fdm_gap("Print-in-place")
    assert f"Radial gap {low:g} to {high:g}" in FLAT
    assert "gap between knuckle faces at least 0.4" in FLAT and "at least two layers, 0.4 mm" in _flat("fdm.md")
    # Square to a 45 degree cone face the gap is sin 45 of the offset along the axis.
    factor = math.sin(math.radians(45))
    assert "0.71 × the offset along the axis: an offset of 0.57 gives 0.4" in FLAT
    assert round(factor, 2) == 0.71 and round(0.57 * factor, 1) == 0.4
    low, high = _fdm_gap("Sliding")
    assert f"Gap {low:g} to {high:g} per side on the flanks" in FLAT


def test_a_living_hinge_is_at_least_two_layers_and_the_flexure_examples_follow_e_h_theta_over_2l():
    low, high = (float(v) for v in re.search(r"Living hinge: ([\d.]+) to ([\d.]+) thick", FLAT).groups())
    assert 2 * 0.2 <= low < high
    assert "e = h × theta / (2 L)" in FLAT
    flexure = 0.8 * math.radians(20) / (2 * 15)
    assert f"0.8 thick, 20 degrees over 15 mm is {flexure * 100:.2f} %" in FLAT
    hinge = 0.5 * math.radians(180) / (2 * 3)
    assert f"0.5 thick, 180 degrees over 3 mm is {hinge * 100:.0f} %" in FLAT
    # The flexure example must pass the limit it cites; the living hinge must be far past any yield strain.
    assert flexure < _snap_limits()["PLA"][1] < 0.03 < hinge


# ---------------------------------------------------------------- threads


def test_coarse_pitches_rise_with_size_and_the_minor_diameters_follow_iso_68_1():
    assert "H = 0.866 P" in FLAT and "D1 = d - 1.0825 P" in FLAT and "d2 = d - 0.6495 P" in FLAT
    # ISO 68-1: the internal thread's flat is cut 5/8 H deep on each side.
    assert 2 * 5 / 8 * math.sqrt(3) / 2 == pytest.approx(1.0825, abs=5e-5)
    rows = _table(ELEMENTS, "Size")
    sizes = [float(row["Size"].lstrip("M")) for row in rows]
    pitches = [float(row["Pitch P"]) for row in rows]
    assert sizes == [3, 4, 5, 6, 8, 10, 12, 16, 20]
    assert pitches == sorted(pitches) and len(set(pitches)) == len(pitches)
    for size, pitch, row in zip(sizes, pitches, rows):
        minor, drill = float(row["Minor Ø D1"]), float(row["Tap drill"])
        assert minor == pytest.approx(size - 1.0825 * pitch, abs=0.006), row
        # The tap drill is about d - P, and leaves the minor diameter for the tap to cut.
        assert minor < drill < size and drill == pytest.approx(size - pitch, abs=0.06), row


def test_the_thread_clearance_arithmetic_holds():
    # A radial offset of a 60 degree profile opens each flank by its sine of 30 degrees.
    assert "A radial offset c gives a gap of c / 2 square to each flank" in FLAT
    assert math.sin(math.radians(30)) == pytest.approx(0.5)


# ---------------------------------------------------------------- gears


def test_lewis_y_rises_with_the_teeth_and_the_gear_rules_follow_their_formulas():
    rows = _table(ELEMENTS, "Teeth z")
    teeth = [row["Teeth z"] for row in rows]
    values = [float(row["Lewis Y"]) for row in rows]
    assert teeth[-1] == "rack" and [int(z) for z in teeth[:-1]] == sorted(int(z) for z in teeth[:-1])
    assert values == sorted(values) and len(set(values)) == len(values) and values[-1] < 0.5
    alpha = math.radians(20)
    assert f"2 / sin² 20 = {2 / math.sin(alpha) ** 2:.1f}" in FLAT and "Below 17 teeth" in FLAT
    assert f"d × cos 20 = {math.cos(alpha):.3f} d" in FLAT
    assert f"about {2 * math.tan(alpha):.2f} w (2 w tan 20)" in FLAT
    # Contact ratio of two 14 tooth gears at a = m z, per unit module: tip radius 8, base radius 7 cos 20.
    reach = 2 * math.sqrt(8**2 - (7 * math.cos(alpha)) ** 2) - 14 * math.sin(alpha)
    assert f"Two 14 tooth gears at the standard distance give {reach / (math.pi * math.cos(alpha)):.2f}" in FLAT
    assert "Keep it 1.2 or more, 1.4 for a gear that carries load" in FLAT
    # A 0.4 nozzle needs about six line widths of tooth at the pitch circle: m 1.5 gives 2.4 mm.
    module = float(re.search(r"m ([\d.]+) or more with a 0.4 nozzle \(a ([\d.]+) mm tooth", FLAT).group(1))
    assert module >= 1.5 and f"a {math.pi * module / 2:.1f} mm tooth" in FLAT
    # The worked Lewis example: 0.5 N m on m 1.5, z 20, b 12.
    y20 = values[teeth.index("20")]
    force = 2 * 500 / (1.5 * 20)
    assert f"F_t = {force:.0f} N, sigma = {force / (12 * 1.5 * y20):.1f} MPa" in FLAT


# ---------------------------------------------------------------- strength.md


def _snap_limits() -> dict[str, tuple[float, float]]:
    limits = {}
    for row in _table(_read("strength.md"), "Material"):
        once, repeated = (float(v) for v in re.findall(r"[\d.]+", row["Snap strain, once / repeated"]))
        limits[row["Material"]] = (once / 100, repeated / 100)
    return limits


def test_snap_strain_limits_sit_below_yield_and_repeated_below_once():
    limits = _snap_limits()
    assert set(limits) == {"PLA", "PETG", "ABS / ASA"}
    strength = _flat("strength.md")
    pla_yield, petg_yield = (
        float(v) / 100
        for v in re.search(
            r"PLA yields at about ([\d.]+) % strain and PETG at about ([\d.]+) %",
            strength,
        ).groups()
    )
    assert "70 % of that" in strength and "60 % of the once value" in strength
    for material, (once, repeated) in limits.items():
        assert 0 < repeated < once, material
        assert repeated == pytest.approx(0.6 * once, abs=0.0006), material
    for material, strain in (("PLA", pla_yield), ("PETG", petg_yield)):
        assert limits[material][0] == pytest.approx(0.7 * strain, abs=0.001) and limits[material][0] < strain, material


def _cantilever_deflection(taper: float, steps: int = 20000) -> float:
    """Tip deflection of a unit cantilever under a unit tip load, root thickness 1, tapering to 1 - taper at the tip."""
    total = 0.0
    for i in range(steps):
        x = (i + 0.5) / steps
        thickness = 1 - taper * x
        total += (1 - x) ** 2 / (thickness**3 / 12) / steps
    return total


def test_the_snap_fit_formulas_are_the_beam_theory_they_quote():
    strength = _flat("strength.md")
    # Root strain per unit tip load is 6 L / (E b h^2); strain = k y h / L^2 inverts the deflection.
    straight, tapered = (6 / _cantilever_deflection(taper) for taper in (0, 0.5))
    assert f"e = {straight:.1f} y h / L^2 for a straight arm" in strength
    assert f"e = {tapered:.2f} y h / L^2 for an arm tapering to h / 2" in strength
    assert f"bends {straight / tapered:.1f} x as far" in strength
    assert "P = b h^2 E e / (6 L)" in strength
    lead = math.tan(math.radians(30))
    assert f"{(0.4 + lead) / (1 - 0.4 * lead):.2f} P at 30 degrees and mu 0.4" in strength
    # The return face locks once 1 - mu tan a reaches zero.
    assert 65 < math.degrees(math.atan(1 / 0.4)) < 70 and "steeper than about 70 at mu 0.4" in strength


def test_strength_md_quotes_each_calc_command_whole():
    strength = _read("strength.md")
    for command in (
        "cadkit.py calc beam --force N --length L (--rect B,H | --rod D) [--material PLA|PETG|ABS|ASA] [--across] [--cycled | --fatigue]",
        "cadkit.py calc snap --length L --thick H --width B --deflect Y [--taper] [--lead-angle 30] [--friction 0.4] [--material M] [--cycled | --fatigue]",
        "cadkit.py calc pin --force N --diameter D [--planes 1|2] [--bearing T] [--steel] [--material M] [--cycled]",
        "cadkit.py calc flex --thick H --bend DEG --length L [--material M] [--cycled]",
    ):
        assert f"`{command}`" in strength, command


# ---------------------------------------------------------------- fdm.md


def test_fdm_md_points_to_elements_md_and_its_new_rules_add_up():
    fdm = _flat("fdm.md")
    assert (REFERENCES / "fdm.md").stat().st_size <= 7 * 1024
    assert "`elements.md`" in fdm
    # OpenSCAD's polygon is inscribed: across flats is d cos(180/n), so the hole is modelled d / cos(180/n).
    assert "d × cos(180 / $fn)" in fdm and "model d / cos(180 / $fn)" in fdm
    width, depth = (float(v) for v in re.search(r"a (\d+) x (\d+) x \d+ mm bed", fdm).groups())
    assert f"diagonal is {math.hypot(width, depth):.0f} mm" in fdm
