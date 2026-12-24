import React from 'react';

type TokenType = 'keyword' | 'string' | 'comment' | 'number' | 'decorator' | 'builtin' | 'plain';

const KEYWORDS_BY_LANG: Record<string, Set<string>> = {
  Python: new Set([
    'def', 'class', 'import', 'from', 'as', 'return', 'if', 'elif', 'else',
    'for', 'while', 'in', 'not', 'and', 'or', 'is', 'try', 'except', 'finally',
    'raise', 'with', 'yield', 'async', 'await', 'pass', 'break', 'continue',
    'lambda', 'global', 'nonlocal', 'assert', 'del', 'True', 'False', 'None',
  ]),
  TypeScript: new Set([
    'import', 'export', 'from', 'default', 'function', 'const', 'let', 'var',
    'class', 'extends', 'implements', 'interface', 'type', 'enum', 'return',
    'if', 'else', 'for', 'while', 'switch', 'case', 'break', 'continue',
    'try', 'catch', 'finally', 'throw', 'new', 'async', 'await', 'true',
    'false', 'null', 'undefined', 'typeof', 'keyof', 'readonly', 'as',
  ]),
  JavaScript: new Set([
    'import', 'export', 'from', 'default', 'function', 'const', 'let', 'var',
    'class', 'extends', 'return', 'if', 'else', 'for', 'while', 'switch',
    'case', 'break', 'continue', 'try', 'catch', 'finally', 'throw', 'new',
    'async', 'await', 'true', 'false', 'null', 'undefined', 'typeof',
  ]),
};

const BUILTINS = new Set([
  'self', 'cls', 'print', 'len', 'dict', 'list', 'set', 'tuple', 'str', 'int',
  'float', 'bool', 'range', 'enumerate', 'isinstance', 'Exception', 'Promise',
  'Array', 'Record', 'React', 'console', 'JSON', 'Math', 'Object', 'Error',
]);

const TOKEN_CLASSES: Record<TokenType, string> = {
  keyword: 'text-purple-400 font-medium',
  string: 'text-emerald-300',
  comment: 'text-slate-500 italic',
  number: 'text-amber-300',
  decorator: 'text-cyan-300',
  builtin: 'text-sky-300',
  plain: 'text-slate-200',
};

const TOKEN_REGEX = /(#.*$|\/\/.*$|"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|@[A-Za-z_][\w.]*|\b\d+(?:\.\d+)?\b|\b[A-Za-z_]\w*\b)/gm;

export function highlightCodeLine(line: string, language: string): React.ReactNode {
  if (!line) return ' ';

  const langKey =
    language === 'TypeScript' || language === 'JavaScript' || language === 'Python'
      ? language
      : 'Python';
  const keywords = KEYWORDS_BY_LANG[langKey] || KEYWORDS_BY_LANG.Python;

  // Handle full-line or trailing comments for non-JSON
  if (language === 'JSON') {
    const jsonParts = line.split(/("(?:\\.|[^"\\])*":?|\b(?:true|false|null)\b|\b\d+(?:\.\d+)?\b)/g);
    return jsonParts.map((part, i) => {
      if (!part) return null;
      if (part.startsWith('"') && part.endsWith('":')) {
        return <span key={i} className="text-cyan-300">{part}</span>;
      }
      if (part.startsWith('"')) {
        return <span key={i} className="text-emerald-300">{part}</span>;
      }
      if (part === 'true' || part === 'false' || part === 'null') {
        return <span key={i} className="text-purple-400">{part}</span>;
      }
      if (/^\d/.test(part)) {
        return <span key={i} className="text-amber-300">{part}</span>;
      }
      return <span key={i} className="text-slate-300">{part}</span>;
    });
  }

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  TOKEN_REGEX.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = TOKEN_REGEX.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    let tokenType: TokenType = 'plain';

    if (
      (token.startsWith('#') && language !== 'Markdown') ||
      (token.startsWith('//') && language !== 'Python')
    ) {
      tokenType = 'comment';
    } else if (
      token.startsWith('"') ||
      token.startsWith("'") ||
      token.startsWith('`')
    ) {
      tokenType = 'string';
    } else if (token.startsWith('@')) {
      tokenType = 'decorator';
    } else if (/^\d/.test(token)) {
      tokenType = 'number';
    } else if (keywords.has(token)) {
      tokenType = 'keyword';
    } else if (BUILTINS.has(token)) {
      tokenType = 'builtin';
    }

    nodes.push(
      <span key={`${match.index}-${token}`} className={TOKEN_CLASSES[tokenType]}>
        {token}
      </span>
    );
    lastIndex = match.index + token.length;
  }

  if (lastIndex < line.length) {
    nodes.push(line.slice(lastIndex));
  }

  return nodes.length > 0 ? nodes : line;
}
