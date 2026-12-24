"""Compatibility fixes for Python versions (e.g. Python 3.14 dataclasses issue).
"""

import sys
import dataclasses

# Python 3.14.0/3.14.1 bugfix: dataclasses._add_slots expects newcls.__init__.__annotate__
# which fails when init=False (e.g. in networkx.utils.configs.Config).
if sys.version_info >= (3, 14):
    _orig_add_slots = getattr(dataclasses, "_add_slots", None)
    if _orig_add_slots is not None:
        def _safe_add_slots(cls, is_frozen, weakref_slot, defined_fields):
            try:
                return _orig_add_slots(cls, is_frozen, weakref_slot, defined_fields)
            except AttributeError as e:
                if "__annotate__" in str(e):
                    if not hasattr(cls.__init__, "__annotate__"):
                        cls.__init__ = lambda self: None
                        return _orig_add_slots(cls, is_frozen, weakref_slot, defined_fields)
                raise
        dataclasses._add_slots = _safe_add_slots
