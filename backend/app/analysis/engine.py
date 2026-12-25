"""Analyze one in-memory Python module. Results contain only JSON-compatible values."""
import ast
import io
import tokenize

from .adapters import ToolFailure, lint, radon_metrics
from .findings import Finding, summarize


class InputError(ValueError):
    """Rejected source, such as empty text or an exceeded resource limit."""


def _source(text):
    if not isinstance(text, str) or not text.strip():
        raise InputError("Supply nonempty Python source text.")
    if len(text) > 102400:
        raise InputError("Input exceeds 100 KiB.")
    try:
        size = len(text.encode("utf-8"))
    except UnicodeEncodeError as exc:
        raise InputError("Input must be valid UTF-8 text.") from exc
    if size > 102400:
        raise InputError("Input exceeds 100 KiB.")
    source = text.replace("\r\n", "\n").replace("\r", "\n")
    lines = source.split("\n")
    if source.endswith("\n"):
        lines.pop()
    if len(lines) > 5000:
        raise InputError("Input exceeds 5,000 physical lines.")
    # Limit expression size before CPython's recursive parser constructs an AST.
    tokens = 0
    try:
        for tok in tokenize.generate_tokens(io.StringIO(source).readline):
            if tok.type in (tokenize.COMMENT, tokenize.NL):
                continue
            tokens = 0 if tok.type == tokenize.NEWLINE else tokens + 1
            if tokens > 800:
                raise InputError("Logical line exceeds the 800-token limit.")
    except (tokenize.TokenError, SyntaxError):
        pass  # Report the parser's located diagnostic.
    return source, lines


def _nodes(tree):
    pending = [(tree, 0, ())]
    count = 0
    while pending:
        node, depth, scope = pending.pop()
        count += 1
        if count > 25000 or depth > 100:
            raise InputError("AST exceeds the node or nesting limit.")
        yield node, scope
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            scope = (*scope, node.name)
        pending.extend((child, depth + 1, scope) for child in ast.iter_child_nodes(node))


def _finding(rule, node, lines, description):
    def column(row, byte):
        return 1 + len(lines[row - 1].encode("utf-8")[:byte].decode("utf-8"))
    return Finding(rule, node.lineno, node.end_lineno, column(node.lineno, node.col_offset),
                   column(node.end_lineno, node.end_col_offset), description)


def _unreachable(node, lines):
    for _, field in ast.iter_fields(node):
        if not isinstance(field, list) or not field or not isinstance(field[0], ast.stmt):
            continue
        terminated = False
        for statement in field:
            if terminated:
                yield _finding("DNA001", statement, lines, "Unreachable statement.")
            elif isinstance(statement, (ast.Return, ast.Raise)):
                terminated = True


def analyze(source: str) -> dict:
    """Return status ok, partial or invalid. Size/shape violations raise InputError."""
    source, lines = _source(source)
    base = {"lines_of_code": len(lines), "score_version": "static-v1"}
    try:
        tree = ast.parse(source)
        nodes = list(_nodes(tree))
        # Validate scope restrictions too (e.g. return outside a function).
        # Compilation never runs a code object or resolves submitted imports.
        compile(tree, "<submission>", "exec", dont_inherit=True)
    except RecursionError as exc:
        raise InputError("Source nesting exceeds the parser limit.") from exc
    except SyntaxError as exc:
        start = max(1, exc.lineno or 1)
        finding = Finding("PY-SYNTAX", start, max(start, exc.end_lineno or start),
                          max(1, exc.offset or 1), max(1, exc.end_offset or exc.offset or 1),
                          exc.msg)
        return dict(base, status="invalid", functions=[], function_count=None, class_count=None,
                    maintainability_index=None, tool_errors={}, **summarize([finding], False))

    findings, functions, definitions = [], [], []
    classes = 0
    for node, scope in nodes:
        findings.extend(_unreachable(node, lines))
        if isinstance(node, ast.ClassDef):
            classes += 1
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            definitions.append(node)
            functions.append({"name": ".".join((*scope, node.name)), "start_line": node.lineno,
                              "end_line": node.end_lineno, "cyclomatic_complexity": None})
    errors = {}
    mi = None
    try:
        complexity, mi = radon_metrics(source, definitions)
        for node, function, value in zip(definitions, functions, complexity, strict=True):
            function["cyclomatic_complexity"] = value
            if value > 10:
                findings.append(_finding("DNA002", node, lines,
                                         f"{function['name']} has cyclomatic complexity {value}."))
    except ToolFailure as exc:
        errors["radon"] = str(exc)
    try:
        findings.extend(lint(source))
    except ToolFailure as exc:
        errors["ruff"] = str(exc)
    functions.sort(key=lambda f: f["start_line"])
    return dict(base, status="partial" if errors else "ok", functions=functions,
                function_count=len(functions), class_count=classes, maintainability_index=mi,
                tool_errors=errors, **summarize(findings, not errors))
