from app.analyzers.ast_parser import PythonASTAnalyzer

def test_ast_symbol_extraction():
    sample_code = '''"""Module docstring."""
import os
import sys as system
from typing import List, Optional
from .models import Response
from ..utils import helper

GLOBAL_VAR = 42

def module_function(a: int, b: str = "default", *args, **kwargs):
    """Function docstring."""
    def inner_nested(x):
        return x * 2
    return inner_nested(a)

class MyService:
    """Class docstring."""
    
    def __init__(self, name: str):
        self.name = name

    def execute(self, task):
        """Method docstring."""
        def local_task_runner():
            pass
        return task
'''
    res = PythonASTAnalyzer.analyze_source("app/service.py", sample_code)
    assert res.syntax_error is None
    assert res.lines_count > 20

    # Verify functions, classes, methods, nested functions
    symbols_by_name = {s.name: s for s in res.symbols}
    
    assert "module_function" in symbols_by_name
    func = symbols_by_name["module_function"]
    assert func.symbol_type == "function"
    assert func.parent_name is None
    assert "a" in func.arguments
    assert "b" in func.arguments
    assert "*args" in func.arguments
    assert "**kwargs" in func.arguments
    assert func.docstring == "Function docstring."

    assert "inner_nested" in symbols_by_name
    nested = symbols_by_name["inner_nested"]
    assert nested.symbol_type == "nested_function"
    assert nested.parent_name == "module_function"

    assert "MyService" in symbols_by_name
    cls_sym = symbols_by_name["MyService"]
    assert cls_sym.symbol_type == "class"
    assert cls_sym.docstring == "Class docstring."

    assert "__init__" in symbols_by_name
    init_m = symbols_by_name["__init__"]
    assert init_m.symbol_type == "method"
    assert init_m.parent_name == "MyService"

    assert "execute" in symbols_by_name
    exec_m = symbols_by_name["execute"]
    assert exec_m.symbol_type == "method"
    assert exec_m.parent_name == "MyService"

    assert "local_task_runner" in symbols_by_name
    assert symbols_by_name["local_task_runner"].symbol_type == "nested_function"
    assert symbols_by_name["local_task_runner"].parent_name == "execute"

    # Verify imports
    import_modules = [(i.module, i.symbol, i.level) for i in res.imports]
    assert ("os", None, 0) in import_modules
    assert ("sys", None, 0) in import_modules
    assert ("typing", "List", 0) in import_modules
    assert ("models", "Response", 1) in import_modules
    assert ("utils", "helper", 2) in import_modules

def test_ast_syntax_error_resilience():
    broken_code = '''
def broken_syntax(
    print("Missing closing paren and colon"
'''
    res = PythonASTAnalyzer.analyze_source("broken.py", broken_code)
    assert res.syntax_error is not None
    assert "SyntaxError" in res.syntax_error
    assert len(res.symbols) == 0
