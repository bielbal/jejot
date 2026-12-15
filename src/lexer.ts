import { ErroJejot, type Posicao } from "./errors.ts";

export type TipoToken =
  | "numero"
  | "string"
  | "ident"
  | "palavra"
  | "simbolo"
  | "tipo"
  | "template"
  | "fim";

export interface Token {
  tipo: TipoToken;
  valor: string;
  posicao: Posicao;
  /** Só para template strings: trechos de texto e fontes das expressões `${...}`. */
  partes?: string[];
  expressoes?: string[];
}

const PALAVRAS = new Set([
  "let",
  "const",
  "var",
  "fn",
  "function",
  "struct",
  "export",
  "if",
  "else",
  "while",
  "for",
  "in",
  "return",
  "break",
  "continue",
  "true",
  "false",
  "null",
  "None",
]);

const SIMBOLOS_2 = ["==", "!=", "<=", ">=", "&&", "||", "+=", "-=", "*=", "/=", "..", "++", "--", "->"];
const SIMBOLOS_1 = new Set("+-*/%(){}[],:;.=<>!&?".split(""));

function ehDigito(c: string): boolean {
  return c >= "0" && c <= "9";
}
function ehLetra(c: string): boolean {
  return /[A-Za-z_À-ÖØ-öø-ÿ]/.test(c);
}

export function tokenizar(fonte: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  let linha = 1;
  let coluna = 1;

  const pos = (): Posicao => ({ linha, coluna });
  const avancar = (n = 1): string => {
    let ultimo = "";
    for (let k = 0; k < n && i < fonte.length; k++) {
      ultimo = fonte[i++];
      if (ultimo === "\n") {
        linha++;
        coluna = 1;
      } else {
        coluna++;
      }
    }
    return ultimo;
  };

  while (i < fonte.length) {
    const c = fonte[i];

    if (c === " " || c === "\t" || c === "\r" || c === "\n") {
      avancar();
      continue;
    }
    // Comentários: // linha e /* bloco */
    if (c === "/" && fonte[i + 1] === "/") {
      while (i < fonte.length && fonte[i] !== "\n") avancar();
      continue;
    }
    if (c === "/" && fonte[i + 1] === "*") {
      const inicio = pos();
      avancar(2);
      while (i < fonte.length && !(fonte[i] === "*" && fonte[i + 1] === "/")) avancar();
      if (i >= fonte.length) throw new ErroJejot("comentário de bloco não fechado. Dica: feche com */.", inicio);
      avancar(2);
      continue;
    }

    const inicio = pos();

    if (ehDigito(c)) {
      let texto = "";
      while (i < fonte.length && ehDigito(fonte[i])) texto += avancar();
      // Parte decimal, sem confundir com o intervalo `1..10`
      if (fonte[i] === "." && ehDigito(fonte[i + 1] ?? "")) {
        texto += avancar();
        while (i < fonte.length && ehDigito(fonte[i])) texto += avancar();
      }
      tokens.push({ tipo: "numero", valor: texto, posicao: inicio });
      continue;
    }

    if (c === "`") {
      avancar();
      const partes: string[] = [];
      const expressoes: string[] = [];
      let texto = "";
      let fechou = false;
      while (i < fonte.length) {
        const atual = fonte[i];
        if (atual === "`") { avancar(); fechou = true; break; }
        if (atual === "$" && fonte[i + 1] === "{") {
          partes.push(texto); texto = "";
          avancar(2);
          let profundidade = 1;
          let expr = "";
          while (i < fonte.length && profundidade > 0) {
            const ch = fonte[i];
            if (ch === "{") profundidade++;
            if (ch === "}") { profundidade--; if (profundidade === 0) { avancar(); break; } }
            expr += avancar();
          }
          if (profundidade !== 0) throw new ErroJejot("template string não fechada: falta '}' depois de '${'. Dica: feche com } e depois com a crase.", inicio);
          expressoes.push(expr);
          continue;
        }
        if (atual === "\\") {
          avancar();
          const esc = avancar();
          const mapa: Record<string, string> = { n: "\n", t: "\t", r: "\r", "\\": "\\", "`": "`", $: "$" };
          texto += mapa[esc] ?? esc;
        } else {
          texto += avancar();
        }
      }
      if (!fechou) throw new ErroJejot("template string não fechada. Dica: feche com outra crase (`).", inicio);
      partes.push(texto);
      tokens.push({ tipo: "template", valor: "", posicao: inicio, partes, expressoes });
      continue;
    }

    if (c === '"' || c === "'") {
      const aspa = avancar();
      let texto = "";
      let fechou = false;
      while (i < fonte.length) {
        const atual = fonte[i];
        if (atual === aspa) {
          avancar();
          fechou = true;
          break;
        }
        if (atual === "\n") break;
        if (atual === "\\") {
          avancar();
          const esc = avancar();
          const mapa: Record<string, string> = {
            n: "\n",
            t: "\t",
            r: "\r",
            "\\": "\\",
            '"': '"',
            "'": "'",
          };
          if (!(esc in mapa)) throw new ErroJejot(`escape inválido '\\${esc}'. Dica: use \\n para quebra de linha, \\" para aspas.`, inicio);
          texto += mapa[esc];
        } else {
          texto += avancar();
        }
      }
      if (!fechou) throw new ErroJejot("string não fechada. Dica: feche o texto com a mesma aspa que abriu.", inicio);
      tokens.push({ tipo: "string", valor: texto, posicao: inicio });
      continue;
    }

    // Anotação de tipo estilo C#/PHP: int, #?string, array<int>
    if (c === "#") {
      avancar();
      let nome = "";
      if (fonte[i] === "?") nome += avancar();
      if (!ehLetra(fonte[i] ?? "")) {
        throw new ErroJejot("esperado nome de tipo depois de '#'. Dica: use int, float, string, bool ou array — ou apague a anotação, ela é opcional.", inicio);
      }
      while (i < fonte.length && (ehLetra(fonte[i]) || ehDigito(fonte[i]))) nome += avancar();
      // Genérico: array<int>, array<array<string>>, array<#?int>
      if (fonte[i] === "<") {
        let profundidade = 0;
        let generico = "";
        while (i < fonte.length) {
          const ch = fonte[i];
          if (ch === "<") profundidade++;
          if (ch === ">") profundidade--;
          generico += avancar();
          if (profundidade === 0) break;
        }
        if (profundidade !== 0) {
          throw new ErroJejot("tipo genérico não fechado. Dica: feche com '>', ex.: array<int>.", inicio);
        }
        nome += generico.replace(/\s+/g, "");
      }
      tokens.push({ tipo: "tipo", valor: nome, posicao: inicio });
      continue;
    }

    if (ehLetra(c)) {
      let nome = "";
      while (i < fonte.length && (ehLetra(fonte[i]) || ehDigito(fonte[i]))) nome += avancar();
      tokens.push({
        tipo: PALAVRAS.has(nome) ? "palavra" : "ident",
        valor: nome,
        posicao: inicio,
      });
      continue;
    }

    const dois = fonte.slice(i, i + 2);
    if (SIMBOLOS_2.includes(dois)) {
      avancar(2);
      tokens.push({ tipo: "simbolo", valor: dois, posicao: inicio });
      continue;
    }
    if (SIMBOLOS_1.has(c)) {
      avancar();
      tokens.push({ tipo: "simbolo", valor: c, posicao: inicio });
      continue;
    }

    throw new ErroJejot(`caractere inesperado '${c}'`, inicio);
  }

  tokens.push({ tipo: "fim", valor: "", posicao: pos() });
  return tokens;
}
