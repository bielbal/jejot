import { ErroJejot } from "./errors.ts";
import { tokenizar, type Token } from "./lexer.ts";
import type {
  AnotacaoTipo,
  Declaracao,
  Expressao,
  Programa,
} from "./ast.ts";

export function analisar(fonte: string): Programa {
  return new Parser(tokenizar(fonte)).programa();
}

class Parser {
  private tokens: Token[];
  private atual = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private espiar(): Token {
    return this.tokens[this.atual];
  }
  private anterior(): Token {
    return this.tokens[this.atual - 1];
  }
  private fim(): boolean {
    return this.espiar().tipo === "fim";
  }
  private conferir(valor: string): boolean {
    const t = this.espiar();
    return (t.tipo === "simbolo" || t.tipo === "palavra") && t.valor === valor;
  }
  private consumir(...valores: string[]): boolean {
    if (valores.some((v) => this.conferir(v))) {
      this.atual++;
      return true;
    }
    return false;
  }
  private esperar(valor: string, contexto: string): Token {
    if (this.conferir(valor)) {
      this.atual++;
      return this.anterior();
    }
    throw new ErroJejot(
      `esperado '${valor}' ${contexto}, encontrado ${this.descrever(this.espiar())}`,
      this.espiar().posicao,
    );
  }
  private esperarIdent(contexto: string): Token {
    const t = this.espiar();
    if (t.tipo !== "ident") {
      throw new ErroJejot(
        `esperado nome ${contexto}, encontrado ${this.descrever(t)}`,
        t.posicao,
      );
    }
    this.atual++;
    return t;
  }
  private descrever(t: Token): string {
    if (t.tipo === "fim") return "fim do arquivo";
    if (t.tipo === "tipo") return `'#${t.valor}'`;
    return `'${t.valor}'`;
  }
  private pontoEVirgulaOpcional(): void {
    while (this.consumir(";")) {
      // separadores vazios são ignorados
    }
  }
  /**
   * Forma principal (limpa): `let nome string`, `let apelido ?string`.
   * Legado aceito: `let nome as string`, `let apelido? as string`, `let nome #string`.
   */
  private anotacaoOpcional(): { anotacao: AnotacaoTipo | null; opcional: boolean } {
    const t = this.espiar();
    // Legado: #tipo / #?tipo
    if (t.tipo === "tipo") {
      this.atual++;
      return { anotacao: t.valor.replace(/^\?/, ""), opcional: t.valor.startsWith("?") };
    }
    // Legado: as tipo
    if (t.tipo === "ident" && t.valor === "as") {
      this.atual++;
      const tipo = this.tipoNomeado();
      return { anotacao: tipo.replace(/^\?/, ""), opcional: tipo.startsWith("?") };
    }
    // Forma limpa: ?tipo (opcional estilo PHP) ou tipo direto
    if (this.conferir("?")) {
      this.atual++;
      return { anotacao: this.tipoNomeado(), opcional: true };
    }
    if (t.tipo === "ident") {
      return { anotacao: this.tipoNomeado(), opcional: false };
    }
    return { anotacao: null, opcional: false };
  }

  /** Tipo sem '#': int, ?string, array<int>, array<array<string>>, nome de struct. */
  private tipoNomeado(): AnotacaoTipo {
    let nome = "";
    if (this.consumir("?")) nome += "?";
    const t = this.espiar();
    if (t.tipo === "tipo") {
      this.atual++;
      return nome + t.valor;
    }
    if (t.tipo !== "ident") {
      throw new ErroJejot(
        "esperado tipo. Dica: use let nome string, let apelido ?string ou let notas array<int> — ou apague a anotação, ela é opcional.",
        t.posicao,
      );
    }
    this.atual++;
    nome += t.valor;
    if (this.consumir("<")) {
      const interno = this.tipoNomeado();
      this.esperar(">", "para fechar o tipo genérico. Dica: ex.: let notas array<int>");
      nome += `<${interno}>`;
    }
    return nome;
  }

  programa(): Programa {
    const corpo: Declaracao[] = [];
    this.pontoEVirgulaOpcional();
    while (!this.fim()) {
      corpo.push(this.declaracao());
      this.pontoEVirgulaOpcional();
    }
    return { tipo: "programa", corpo };
  }

  private bloco(): Declaracao[] {
    this.esperar("{", "para abrir o bloco");
    const corpo: Declaracao[] = [];
    this.pontoEVirgulaOpcional();
    while (!this.conferir("}") && !this.fim()) {
      corpo.push(this.declaracao());
      this.pontoEVirgulaOpcional();
    }
    this.esperar("}", "para fechar o bloco");
    return corpo;
  }

  private declaracao(): Declaracao {
    const t = this.espiar();
    if (t.tipo === "palavra") {
      switch (t.valor) {
        case "let":
        case "const":
        case "var":
          return this.declVariavel();
        case "fn":
        case "function":
          return this.declFuncao();
        case "struct":
          return this.declStruct();
        case "export":
          return this.declExport();
        case "if":
          return this.comandoIf();
        case "while":
          return this.comandoWhile();
        case "for":
          return this.comandoFor();
        case "return":
          throw new ErroJejot(
            "'return' não existe na jejot. Dica: a última expressão da função é o retorno — ex.: fn soma(a int, b int) int { a + b }",
            t.posicao,
          );
        case "break":
          this.atual++;
          return { tipo: "break", posicao: t.posicao };
        case "continue":
          this.atual++;
          return { tipo: "continue", posicao: t.posicao };
      }
    }
    if (this.conferir("{")) {
      return { tipo: "bloco", corpo: this.bloco(), posicao: t.posicao };
    }
    const expressao = this.expressao();
    return { tipo: "expressao", expressao, posicao: expressao.posicao };
  }

  private declVariavel(): Declaracao {
    const palavra = this.espiar();
    this.atual++;
    const nome = this.esperarIdent("da variável");
    const legadoOpcional = this.consumir("?");
    const { anotacao, opcional: opcionalTipo } = this.anotacaoOpcional();
    const opcional = legadoOpcional || opcionalTipo;
    let inicial: Expressao | null = null;
    if (this.consumir("=")) inicial = this.expressao();
    if (palavra.valor === "const" && inicial === null && !opcional) {
      throw new ErroJejot(`constante '${nome.valor}' precisa de valor inicial`, nome.posicao);
    }
    return {
      tipo: "variavel",
      constante: palavra.valor === "const",
      nome: nome.valor,
      opcional,
      anotacao,
      inicial,
      posicao: palavra.posicao,
    };
  }

  private declFuncao(): Declaracao {
    const palavra = this.espiar();
    this.atual++;
    const nome = this.esperarIdent("da função");
    this.esperar("(", "depois do nome da função");
    const parametros = [];
    if (!this.conferir(")")) {
      do {
        const p = this.esperarIdent("do parâmetro");
        const legadoOpcional = this.consumir("?");
        const { anotacao, opcional: opcionalTipo } = this.anotacaoOpcional();
        parametros.push({
          nome: p.valor,
          opcional: legadoOpcional || opcionalTipo,
          anotacao,
          posicao: p.posicao,
        });
      } while (this.consumir(","));
    }
    this.esperar(")", "para fechar os parâmetros");
    // Retorno: forma limpa fn soma(a int, b int) int { ... }
    // Legado aceito: -> int, as int, #int.
    let retorno: AnotacaoTipo | null = null;
    if (this.consumir("->")) {
      retorno = this.tipoNomeado();
    } else {
      retorno = this.anotacaoOpcional().anotacao;
    }
    const corpo = this.bloco();
    return {
      tipo: "funcao",
      nome: nome.valor,
      parametros,
      retorno,
      corpo,
      posicao: palavra.posicao,
    };
  }

  private declStruct(): Declaracao {
    const palavra = this.espiar();
    this.atual++;
    const nome = this.esperarIdent("da struct");
    this.esperar("{", "para abrir os campos da struct");
    const campos = [];
    this.pontoEVirgulaOpcional();
    while (!this.conferir("}") && !this.fim()) {
      const campo = this.esperarIdent("do campo da struct");
      const legadoOpcional = this.consumir("?");
      const { anotacao, opcional: opcionalTipo } = this.anotacaoOpcional();
      campos.push({
        nome: campo.valor,
        opcional: legadoOpcional || opcionalTipo,
        anotacao,
        posicao: campo.posicao,
      });
      this.consumir(",");
      this.pontoEVirgulaOpcional();
    }
    this.esperar("}", "para fechar os campos da struct");
    return { tipo: "struct", nome: nome.valor, campos, posicao: palavra.posicao };
  }

  private declExport(): Declaracao {
    const palavra = this.espiar();
    this.atual++;
    this.esperar("&", "depois de 'export' (sintaxe: export &nome)");
    const nome = this.esperarIdent("a exportar");
    return { tipo: "export", nome: nome.valor, posicao: palavra.posicao };
  }

  private comandoIf(): Declaracao {
    const palavra = this.espiar();
    this.atual++;
    const condicao = this.expressao();
    const entao = this.bloco();
    let senao: Declaracao[] | null = null;
    if (this.consumir("else")) {
      senao = this.conferir("if") ? [this.comandoIf()] : this.bloco();
    }
    return { tipo: "if", condicao, entao, senao, posicao: palavra.posicao };
  }

  private comandoWhile(): Declaracao {
    const palavra = this.espiar();
    this.atual++;
    const condicao = this.expressao();
    const corpo = this.bloco();
    return { tipo: "while", condicao, corpo, posicao: palavra.posicao };
  }

  private comandoFor(): Declaracao {
    const palavra = this.espiar();
    this.atual++;
    // Estilo JavaScript: for (let i = 0; i < 10; i++) { ... }
    if (this.consumir("(")) {
      let inicio: Declaracao | null = null;
      if (!this.conferir(";")) {
        inicio = this.conferir("let") || this.conferir("const") || this.conferir("var")
          ? this.declVariavel()
          : { tipo: "expressao", expressao: this.expressao(), posicao: palavra.posicao };
      }
      this.esperar(";", "depois do início do for");
      const condicao = this.conferir(";") ? null : this.expressao();
      this.esperar(";", "depois da condição do for");
      const passo = this.conferir(")") ? null : this.expressao();
      this.esperar(")", "para fechar o for");
      const corpo = this.bloco();
      return { tipo: "for-classico", inicio, condicao, passo, corpo, posicao: palavra.posicao };
    }
    const variavel = this.esperarIdent("da variável do for");
    this.esperar("in", "depois da variável do for. Dica: use for x in lista { ... } ou o estilo JS for (let i = 0; i < 10; i++) { ... }");
    const iteravel = this.expressao();
    const corpo = this.bloco();
    return {
      tipo: "for",
      variavel: variavel.valor,
      iteravel,
      corpo,
      posicao: palavra.posicao,
    };
  }

  /** Usado para analisar as expressões dentro de template strings. */
  expressaoPublica(): Expressao {
    const expr = this.expressao();
    if (!this.fim()) {
      throw new ErroJejot("expressão inválida dentro de ${...}", this.espiar().posicao);
    }
    return expr;
  }

  // ---- Expressões (precedência crescente) ----

  private expressao(): Expressao {
    return this.atribuicao();
  }

  private atribuicao(): Expressao {
    const esquerda = this.ouLogico();
    const t = this.espiar();
    if (
      t.tipo === "simbolo" &&
      ["=", "+=", "-=", "*=", "/="].includes(t.valor)
    ) {
      this.atual++;
      if (!["variavel", "indice", "campo"].includes(esquerda.tipo)) {
        throw new ErroJejot("alvo de atribuição inválido", esquerda.posicao);
      }
      const valor = this.atribuicao();
      return {
        tipo: "atribuicao",
        alvo: esquerda,
        operador: t.valor as "=" | "+=" | "-=" | "*=" | "/=",
        valor,
        posicao: esquerda.posicao,
      };
    }
    return esquerda;
  }

  private ouLogico(): Expressao {
    let esquerda = this.eLogico();
    while (this.consumir("||")) {
      const direita = this.eLogico();
      esquerda = {
        tipo: "logica",
        operador: "||",
        esquerda,
        direita,
        posicao: esquerda.posicao,
      };
    }
    return esquerda;
  }

  private eLogico(): Expressao {
    let esquerda = this.igualdade();
    while (this.consumir("&&")) {
      const direita = this.igualdade();
      esquerda = {
        tipo: "logica",
        operador: "&&",
        esquerda,
        direita,
        posicao: esquerda.posicao,
      };
    }
    return esquerda;
  }

  private binaria(
    proximo: () => Expressao,
    operadores: string[],
  ): Expressao {
    let esquerda = proximo();
    for (;;) {
      const t = this.espiar();
      if (t.tipo === "simbolo" && operadores.includes(t.valor)) {
        this.atual++;
        const direita = proximo();
        esquerda = {
          tipo: "binaria",
          operador: t.valor,
          esquerda,
          direita,
          posicao: esquerda.posicao,
        };
      } else {
        return esquerda;
      }
    }
  }

  private igualdade(): Expressao {
    return this.binaria(() => this.comparacao(), ["==", "!="]);
  }
  private comparacao(): Expressao {
    return this.binaria(() => this.intervalo(), ["<", "<=", ">", ">="]);
  }
  private intervalo(): Expressao {
    const esquerda = this.termo();
    if (this.consumir("..")) {
      const direita = this.termo();
      return {
        tipo: "intervalo",
        inicio: esquerda,
        fim: direita,
        posicao: esquerda.posicao,
      };
    }
    return esquerda;
  }
  private termo(): Expressao {
    return this.binaria(() => this.fator(), ["+", "-"]);
  }
  private fator(): Expressao {
    return this.binaria(() => this.unaria(), ["*", "/", "%"]);
  }

  private unaria(): Expressao {
    const t = this.espiar();
    if (t.tipo === "simbolo" && (t.valor === "++" || t.valor === "--")) {
      this.atual++;
      return {
        tipo: "incremento",
        alvo: this.unaria(),
        delta: t.valor === "++" ? 1 : -1,
        prefixo: true,
        posicao: t.posicao,
      };
    }
    if (t.tipo === "simbolo" && (t.valor === "-" || t.valor === "!")) {
      this.atual++;
      return {
        tipo: "unaria",
        operador: t.valor as "-" | "!",
        operando: this.unaria(),
        posicao: t.posicao,
      };
    }
    return this.posfixa();
  }

  private posfixa(): Expressao {
    let expr = this.primaria();
    for (;;) {
      if (this.consumir("(")) {
        const argumentos: Expressao[] = [];
        if (!this.conferir(")")) {
          do {
            argumentos.push(this.expressao());
          } while (this.consumir(","));
        }
        this.esperar(")", "para fechar os argumentos");
        expr = {
          tipo: "chamada",
          funcao: expr,
          argumentos,
          posicao: expr.posicao,
        };
      } else if (this.consumir("[")) {
        const indice = this.expressao();
        this.esperar("]", "para fechar o índice");
        expr = { tipo: "indice", objeto: expr, indice, posicao: expr.posicao };
      } else if (this.conferir("++") || this.conferir("--")) {
        const op = this.espiar();
        this.atual++;
        expr = {
          tipo: "incremento",
          alvo: expr,
          delta: op.valor === "++" ? 1 : -1,
          prefixo: false,
          posicao: expr.posicao,
        };
      } else if (this.consumir(".")) {
        const campo = this.esperarIdent("do campo depois de '.'");
        expr = {
          tipo: "campo",
          objeto: expr,
          campo: campo.valor,
          posicao: expr.posicao,
        };
      } else {
        return expr;
      }
    }
  }

  private primaria(): Expressao {
    const t = this.espiar();

    if (t.tipo === "numero") {
      this.atual++;
      return { tipo: "literal", valor: Number(t.valor), posicao: t.posicao };
    }
    if (t.tipo === "string") {
      this.atual++;
      return { tipo: "literal", valor: t.valor, posicao: t.posicao };
    }
    if (t.tipo === "template") {
      this.atual++;
      const expressoes = (t.expressoes ?? []).map(
        (fonte) => new Parser(tokenizar(fonte)).expressaoPublica(),
      );
      return { tipo: "template", partes: t.partes ?? [""], expressoes, posicao: t.posicao };
    }
    if (t.tipo === "palavra") {
      if (t.valor === "true" || t.valor === "false") {
        this.atual++;
        return { tipo: "literal", valor: t.valor === "true", posicao: t.posicao };
      }
      if (t.valor === "null" || t.valor === "None") {
        this.atual++;
        return { tipo: "literal", valor: null, posicao: t.posicao };
      }
    }
    if (this.consumir("(")) {
      const expr = this.expressao();
      this.esperar(")", "para fechar o parêntese");
      return expr;
    }
    if (this.consumir("[")) {
      const elementos: Expressao[] = [];
      if (!this.conferir("]")) {
        do {
          elementos.push(this.expressao());
        } while (this.consumir(","));
      }
      this.esperar("]", "para fechar o array");
      return { tipo: "array", elementos, posicao: t.posicao };
    }
    if (t.tipo === "ident") {
      this.atual++;
      // Instância de struct: nome { campo: valor, ... }
      // Lookahead p/ não confundir com bloco: if x >= limite { ... }
      const ehInstancia =
        this.conferir("{") &&
        ((this.tokens[this.atual + 1]?.tipo === "ident" &&
          this.tokens[this.atual + 2]?.valor === ":") ||
          this.tokens[this.atual + 1]?.valor === "}");
      if (ehInstancia) {
        this.atual++;
        const campos = [];
        this.pontoEVirgulaOpcional();
        while (!this.conferir("}") && !this.fim()) {
          const campo = this.esperarIdent("do campo da struct");
          this.esperar(":", "depois do nome do campo");
          campos.push({
            nome: campo.valor,
            valor: this.expressao(),
            posicao: campo.posicao,
          });
          this.consumir(",");
          this.pontoEVirgulaOpcional();
        }
        this.esperar("}", "para fechar a instância da struct");
        return {
          tipo: "instancia",
          struct: t.valor,
          campos,
          posicao: t.posicao,
        };
      }
      return { tipo: "variavel", nome: t.valor, posicao: t.posicao };
    }

    throw new ErroJejot(
      `expressão inesperada: ${this.descrever(t)}. Dica: confira se não falta um valor, uma vírgula ou fechar um parêntese/chave antes daqui.`,
      t.posicao,
    );
  }
}
