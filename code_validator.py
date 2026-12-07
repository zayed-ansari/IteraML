import ast


IMPORT_FIXES = {
    ("sklearn.preprocessing", "SimpleImputer"): "sklearn.impute",
    ("sklearn.preprocessing", "KNNImputer"): "sklearn.impute",
    ("sklearn.preprocessing", "IterativeImputer"): "sklearn.impute",
}


class ImportRepair(ast.NodeTransformer):

    def __init__(self):
        self.fixes = []

    def visit_ImportFrom(self, node):
        if node.level != 0:
            return node

        remaining = []
        corrected = []

        for alias in node.names:
            key = (node.module, alias.name)

            if key in IMPORT_FIXES:
                correct_module = IMPORT_FIXES[key]

                new_node = ast.ImportFrom(
                    module=correct_module,
                    names=[alias],
                    level=0,
                )

                corrected.append(
                    ast.copy_location(new_node, node)
                )

                self.fixes.append(
                    f"{alias.name}: "
                    f"{node.module} -> {correct_module}"
                )

            else:
                remaining.append(alias)

        if not corrected:
            return node

        if remaining:
            node.names = remaining
            corrected.insert(0, node)

        return corrected


def repair_code(code: str):
    try:
        tree = ast.parse(code)
    except SyntaxError:
        return code, []

    transformer = ImportRepair()
    tree = transformer.visit(tree)

    if not transformer.fixes:
        return code, []

    ast.fix_missing_locations(tree)
    repaired_code = ast.unparse(tree)

    return repaired_code, transformer.fixes
