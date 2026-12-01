# Prompt to Bench repair-feedback texts (the 'checklist' feedback of the h4 harness)

Extract, not an upstream file. Source: https://github.com/ATinyGreenCell/prompt-to-bench at commit fc460a4a2f57e956f2790888c7e7c7ec5bc1dc43, file `bench/run_bench.py`, lines 58-67 (https://github.com/ATinyGreenCell/prompt-to-bench/blob/fc460a4a2f57e956f2790888c7e7c7ec5bc1dc43/bench/run_bench.py#L58-L67).
License of the source file: CC-BY-4.0 AND MIT (see LICENSE beside this folder).
Used by `feedback_message()` (bench/run_bench.py:319-336) after a failed attempt; `--feedback checklist` with `--system bench/prompts/system_idioms_examples.md` is the h4 harness (bench/README.md:78).

## Text as the program sends it (string literal decoded, otherwise unchanged)

````text
ASK:

Reply with the complete corrected file in a single ```openscad code block.

SYNTAX_HINTS:

Common causes: syntax from Python or C that OpenSCAD does not have (a list comprehension is [for (i = [0 : n - 1]) expression]; there is no continue, break, while, return or +=; a function is function f(x) = expression;), a missing ; or } just before the line named, a 2D shape (square, circle, polygon) used without linear_extrude or rotate_extrude, or a module that is not built in. 

CHECKLIST:

Check the part against the specification before you write the file. In plain text, without code, list every size, count, spacing and position the specification gives, each with the value the report shows for it (or "not shown"), and mark each line OK or WRONG. Then change the code for every WRONG line. 

UNCHANGED:

Your last file was identical to the one before it, so it built the same part again: change it this time. 
````

## Source lines 58-67, verbatim

````python
ASK = "Reply with the complete corrected file in a single ```openscad code block."
# --feedback checklist only (the default report feedback is unchanged)
SYNTAX_HINTS = ("Common causes: syntax from Python or C that OpenSCAD does not have (a list comprehension is "
                "[for (i = [0 : n - 1]) expression]; there is no continue, break, while, return or +=; a function "
                "is function f(x) = expression;), a missing ; or } just before the line named, a 2D shape (square, "
                "circle, polygon) used without linear_extrude or rotate_extrude, or a module that is not built in. ")
CHECKLIST = ("Check the part against the specification before you write the file. In plain text, without code, list "
             "every size, count, spacing and position the specification gives, each with the value the report shows "
             "for it (or \"not shown\"), and mark each line OK or WRONG. Then change the code for every WRONG line. ")
UNCHANGED = "Your last file was identical to the one before it, so it built the same part again: change it this time. "
````

How the runner assembles them, bench/run_bench.py lines 319-336, verbatim:

```python
def feedback_message(kind, render_res, report_text, how, unchanged=False):
    if how == "none":
        return "I could not find any OpenSCAD code in your reply. " + ASK
    again = UNCHANGED if kind == "checklist" and unchanged else ""
    if not render_res["ok"]:
        msgs = "\n".join(keep_messages(render_res["messages"], 15)) or render_res["log"][-800:]
        hints = SYNTAX_HINTS if kind == "checklist" else ""
        return ("OpenSCAD could not build a printable part from your file. Its messages were:\n"
                f"{msgs}\n{hints}{again}Fix the problem. " + ASK)
    if kind == "report":
        return ("Your file rendered. This is a measurement report of the part it produces:\n\n"
                f"{report_text}\n\nCompare every number in the report with the specification. "
                "Find what does not match and fix it. " + ASK)
    if kind == "checklist":
        return ("Your file rendered. This is a measurement report of the part it produces:\n\n"
                f"{report_text}\n\n{CHECKLIST}{again}" + ASK)
    return ("Your file rendered, but the part does not match the specification. "
            "Re-read the specification carefully and fix the design. " + ASK)
```
