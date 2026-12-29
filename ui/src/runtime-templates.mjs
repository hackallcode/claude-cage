const formatToken = /%(?:\[[0-9]+\])?[-+ #0]*[0-9]*(?:\.[0-9]+)?[sdqvfw]/g;
const escapeRegex = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function compile(source) {
  let pattern = '^', offset = 0;
  for (const match of source.matchAll(formatToken)) {
    pattern += escapeRegex(source.slice(offset, match.index));
    if (match[0].endsWith('d')) pattern += '([+-]?\\d+)';
    else pattern += match[0].endsWith('q') ? '([\\s\\S]+?)' : '([\\s\\S]*?)';
    offset = match.index + match[0].length;
  }
  return new RegExp(pattern + escapeRegex(source.slice(offset)) + '$');
}

// Values from the backend stay unchanged when filling a localized template.
export function runtimeTemplateLookup(messages) {
  const templates = Object.entries(messages)
    .filter(([source]) => /%/.test(source) && [...source.matchAll(formatToken)].length)
    .sort((a, b) => b[0].length - a[0].length)
    .map(([source, target]) => ({ pattern: compile(source), target }));

  return source => {
    if (Object.hasOwn(messages, source)) return messages[source];
    if (!/\p{Script=Han}/u.test(source)) return source;
    for (const { pattern, target } of templates) {
      const match = source.match(pattern);
      if (!match) continue;
      let index = 1;
      return target.replace(formatToken, () => match[index++]);
    }
    return source;
  };
}
