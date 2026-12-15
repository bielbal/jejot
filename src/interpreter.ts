import { ErroJejot, type Posicao } from "./errors.ts";
import type {
  AnotacaoTipo,
  Declaracao,
  DeclFuncao,
  DeclStruct,
  Expressao,
  Programa,
} from "./ast.ts";

export type Valor =
  | number
  | string
  | boolean
  | null
  | Valor[]
  | InstanciaStruct
  | FuncaoJejot
  | FuncaoNativa
  | TipoStruct;

export interface InstanciaStruct {
  __struct: string;
  campos: Map<string, Valor>;
  anotacoes: Map<string, AnotacaoTipo | null>;
  opcionais: Set<string>;
}

interface FuncaoJejot {
  __funcao: true;
  decl: DeclFuncao;
  ambiente: Ambiente;
}

interface FuncaoNativa {
  __nativa: true;
  nome: string;
  aridade: [number, number];
  chamar: (args: Valor[], posicao: Posicao) => Valor;
}

interface TipoStruct {
  __tipoStruct: true;
  decl: DeclStruct;
}

interface Ligacao {
  valor: Valor;
  constante: boolean;
  anotacao: AnotacaoTipo | null;
  opcional: boolean;
}

class Ambiente {
  private valores = new Map<string, Ligacao>();
  readonly pai: Ambiente | null;

  constructor(pai: Ambiente | null = null) {
    this.pai = pai;
  }

  definir(
    nome: string,
    valor: Valor,
    constante: boolean,
    anotacao: AnotacaoTipo | null,
    posicao: Posicao,
    opcional = false,
  ): void {
    if (this.valores.has(nome)) {
      throw new ErroJejot(
        `'${nome}' já foi declarado neste escopo. Dica: para mudar o valor, use só ${nome} = novoValor, sem let de novo.`,
        posicao,
      );
    }
    this.valores.set(nome, { valor, constante, anotacao, opcional });
  }

  private encontrar(nome: string): Ligacao | null {
    const ligacao = this.valores.get(nome);
    if (ligacao) return ligacao;
    return this.pai ? this.pai.encontrar(nome) : null;
  }

  private nomesVisiveis(): string[] {
    const nomes = [...this.valores.keys()];
    return this.pai ? [...nomes, ...this.pai.nomesVisiveis()] : nomes;
  }

  obter(nome: string, posicao: Posicao, permitirNoneOpcional = false): Valor {
    const ligacao = this.encontrar(nome);
    if (ligacao && ligacao.opcional && ligacao.valor === null && !permitirNoneOpcional) {
      throw new ErroJejot(
        `'${nome}' é opcional e está None. Dica: confira antes de usar: if ${nome} != None { ... } ou dê um valor com ${nome} = ...`,
        posicao,
      );
    }
    if (!ligacao) {
      const parecido = this.nomesVisiveis().find(
        (n) => n.toLowerCase() === nome.toLowerCase() || n.startsWith(nome) || nome.startsWith(n),
      );
      throw new ErroJejot(
        `variável '${nome}' não declarada. Dica: ${parecido ? `você quis dizer '${parecido}'? Ou declare antes com let ${nome} = ...` : `declare antes com let ${nome} = valor.`}`,
        posicao,
      );
    }
    return ligacao.valor;
  }

  atribuir(nome: string, valor: Valor, posicao: Posicao): void {
    const ligacao = this.encontrar(nome);
    if (!ligacao) {
      throw new ErroJejot(
        `variável '${nome}' não declarada. Dica: declare antes com let ${nome} = valor.`,
        posicao,
      );
    }
    if (ligacao.constante) {
      throw new ErroJejot(
        `não é possível reatribuir a constante '${nome}'. Dica: troque const por let se o valor precisa mudar.`,
        posicao,
      );
    }
    conferirTipo(ligacao.anotacao, valor, `variável '${nome}'`, posicao, ligacao.opcional);
    ligacao.valor = valor;
  }
}

class SinalBreak {}
class SinalContinue {}

export function nomeDoTipo(valor: Valor): string {
  if (valor === null) return "None";
  if (Array.isArray(valor)) return "array";
  if (typeof valor === "number") return Number.isInteger(valor) ? "int" : "float";
  if (typeof valor === "boolean") return "bool";
  if (typeof valor === "object") {
    if ("__struct" in valor) return valor.__struct;
    if ("__tipoStruct" in valor) return "struct";
    return "function";
  }
  return typeof valor;
}

const APELIDOS: Record<string, string> = { number: "float", boolean: "bool" };

/** O valor combina com a anotação? Aceita int/float/string/bool/array/void,
 *  apelidos number/boolean, nullable #?string, genéricos array<int> e structs. */
export function combinaComTipo(anotacao: string, valor: Valor): boolean {
  if (anotacao.startsWith("?")) {
    return valor === null || combinaComTipo(anotacao.slice(1), valor);
  }
  const generico = anotacao.match(/^array<(.+)>$/);
  if (generico) {
    return Array.isArray(valor) && valor.every((v) => combinaComTipo(generico[1].replace(/^#/, ""), v));
  }
  const tipo = APELIDOS[anotacao] ?? anotacao;
  switch (tipo) {
    case "int":
      return typeof valor === "number" && Number.isInteger(valor);
    case "float":
      return typeof valor === "number";
    case "string":
      return typeof valor === "string";
    case "bool":
      return typeof valor === "boolean";
    case "array":
      return Array.isArray(valor);
    case "void":
    case "null":
      return valor === null;
    default:
      return (
        typeof valor === "object" &&
        valor !== null &&
        "__struct" in valor &&
        valor.__struct === tipo
      );
  }
}

function conferirTipo(
  anotacao: AnotacaoTipo | null,
  valor: Valor,
  contexto: string,
  posicao: Posicao,
  opcional = false,
): void {
  if (anotacao === null) return;
  if (opcional && valor === null) return;
  if (!combinaComTipo(anotacao, valor)) {
    const base = anotacao.replace(/^\?/, "").replace(/<.*>$/, "");
    const conversao = ["int", "float", "string", "bool"].includes(base)
      ? ` Para converter de propósito, use ${base}(valor).`
      : "";
    const nullable = valor === null ? " Se None for válido aqui, declare como opcional: nome ?" + anotacao + "." : "";
    throw new ErroJejot(
      `tipo incorreto em ${contexto}: esperado ${anotacao}, recebido ${nomeDoTipo(valor)}. ` +
        `Dica: ajuste o valor, troque a anotação ou apague a anotação (ela é opcional).${conversao}${nullable}`,
      posicao,
    );
  }
}

export function formatar(valor: Valor): string {
  if (valor === null) return "None";
  if (typeof valor === "string") return valor;
  if (Array.isArray(valor)) {
    return `[${valor.map((v) => (typeof v === "string" ? `"${v}"` : formatar(v))).join(", ")}]`;
  }
  if (typeof valor === "object") {
    if ("__struct" in valor) {
      const campos = [...valor.campos.entries()]
        .map(([k, v]) => `${k}: ${typeof v === "string" ? `"${v}"` : formatar(v)}`)
        .join(", ");
      return `${valor.__struct} { ${campos} }`;
    }
    if ("__tipoStruct" in valor) return `<struct ${valor.decl.nome}>`;
    if ("__nativa" in valor) return `<função ${valor.nome}>`;
    return `<função ${valor.decl.nome}>`;
  }
  return String(valor);
}

export interface OpcoesInterpretador {
  /** Recebe cada linha impressa por `print`. Padrão: console.log. */
  imprimir?: (linha: string) => void;
}

export class Interpretador {
  private global: Ambiente;
  /** Nomes/campos opcionais já conferidos com `!= None` no bloco atual. */
  private conferidos = new Set<string>();
  private imprimir: (linha: string) => void;
  readonly exportados = new Set<string>();

  constructor(opcoes: OpcoesInterpretador = {}) {
    this.imprimir = opcoes.imprimir ?? ((linha) => console.log(linha));
    this.global = new Ambiente();
    this.instalarNativas();
  }

  private nativa(
    nome: string,
    aridade: [number, number],
    chamar: FuncaoNativa["chamar"],
  ): void {
    const fn: FuncaoNativa = { __nativa: true, nome, aridade, chamar };
    this.global.definir(nome, fn, true, null, { linha: 0, coluna: 0 });
  }

  private instalarNativas(): void {
    this.nativa("print", [0, Infinity], (args) => {
      this.imprimir(args.map(formatar).join(" "));
      return null;
    });
    // console.log(...) para quem vem do JavaScript
    const log: FuncaoNativa = {
      __nativa: true,
      nome: "console.log",
      aridade: [0, Infinity],
      chamar: (args) => {
        this.imprimir(args.map(formatar).join(" "));
        return null;
      },
    };
    const consoleObj: InstanciaStruct = {
      __struct: "console",
      campos: new Map([["log", log]]),
      anotacoes: new Map([["log", null]]),
      opcionais: new Set(),
    };
    this.global.definir("console", consoleObj, true, null, { linha: 0, coluna: 0 });

    // Conversões explícitas estilo C#/PHP: int(), float(), string(), bool()
    const paraNumero = (nome: string, v: Valor, posicao: Posicao): number => {
      if (typeof v === "number") return v;
      if (typeof v === "string" && v.trim() !== "" && !Number.isNaN(Number(v))) {
        return Number(v);
      }
      if (typeof v === "boolean") return v ? 1 : 0;
      throw new ErroJejot(
        `${nome}() não sabe converter #${nomeDoTipo(v)}. Dica: passe um número ou um texto numérico, ex.: ${nome}("42").`,
        posicao,
      );
    };
    this.nativa("int", [1, 1], (args, posicao) => Math.trunc(paraNumero("int", args[0], posicao)));
    this.nativa("float", [1, 1], (args, posicao) => paraNumero("float", args[0], posicao));
    this.nativa("string", [1, 1], (args) => formatar(args[0]));
    this.nativa("bool", [1, 1], (args, posicao) => {
      const v = args[0];
      if (typeof v === "boolean") return v;
      if (typeof v === "number") return v !== 0;
      if (v === null) return false;
      if (v === "true") return true;
      if (v === "false") return false;
      throw new ErroJejot(
        `bool() não sabe converter #${nomeDoTipo(v)}. Dica: passe true/false, um número ou o texto "true"/"false".`,
        posicao,
      );
    });
    this.nativa("len", [1, 1], (args, posicao) => {
      const v = args[0];
      if (typeof v === "string" || Array.isArray(v)) return v.length;
      throw new ErroJejot(
        `len espera string ou array, recebeu #${nomeDoTipo(v)}`,
        posicao,
      );
    });
    this.nativa("push", [2, 2], (args, posicao) => {
      const [alvo, valor] = args;
      if (!Array.isArray(alvo)) {
        throw new ErroJejot(`push espera array, recebeu #${nomeDoTipo(alvo)}`, posicao);
      }
      alvo.push(valor);
      return alvo;
    });
    this.nativa("pop", [1, 1], (args, posicao) => {
      const alvo = args[0];
      if (!Array.isArray(alvo)) {
        throw new ErroJejot(`pop espera array, recebeu #${nomeDoTipo(alvo)}`, posicao);
      }
      return alvo.pop() ?? null;
    });
    this.nativa("str", [1, 1], (args) => formatar(args[0]));
    this.nativa("type", [1, 1], (args) => nomeDoTipo(args[0]));
  }

  /** Executa o programa; devolve o valor da última expressão (útil no REPL). */
  executar(programa: Programa): Valor {
    let ultimo: Valor = null;
    for (const decl of programa.corpo) {
      ultimo = this.executarDeclaracao(decl, this.global);
    }
    return ultimo;
  }

  /** Nome/campo conferido numa condição `x != None` / `x == None`, ou null. */
  private alvoConferenciaNone(expr: Expressao): string | null {
    if (expr.tipo === "unaria" && expr.operador === "!") {
      return this.alvoConferenciaNone(expr.operando);
    }
    if (expr.tipo !== "binaria" || (expr.operador !== "!=" && expr.operador !== "==")) {
      return null;
    }
    const ehNone = (e: Expressao): boolean => e.tipo === "literal" && e.valor === null;
    const nomeDe = (e: Expressao): string | null => {
      if (e.tipo === "variavel") return e.nome;
      if (e.tipo === "campo" && e.objeto.tipo === "variavel") {
        return `${e.objeto.nome}.${e.campo}`;
      }
      return null;
    };
    if (ehNone(expr.direita)) return nomeDe(expr.esquerda);
    if (ehNone(expr.esquerda)) return nomeDe(expr.direita);
    return null;
  }

  private ehIgualNone(expr: Expressao): boolean {
    if (expr.tipo === "unaria" && expr.operador === "!") return !this.ehIgualNone(expr.operando);
    return expr.tipo === "binaria" && expr.operador === "==";
  }

  private executarBloco(corpo: Declaracao[], ambiente: Ambiente): Valor {
    let ultimo: Valor = null;
    for (const decl of corpo) {
      ultimo = this.executarDeclaracao(decl, ambiente);
      // Guarda em laço: if x == None { break/continue } => depois, x não é None
      if (decl.tipo === "if" && this.ehIgualNone(decl.condicao)) {
        const alvo = this.alvoConferenciaNone(decl.condicao);
        const sai = decl.entao.some((d) => ["break", "continue"].includes(d.tipo));
        if (alvo && sai) this.conferidos.add(alvo);
      }
    }
    return ultimo;
  }

  private exigirBooleano(valor: Valor, contexto: string, posicao: Posicao): boolean {
    if (typeof valor !== "boolean") {
      throw new ErroJejot(
        `condição do ${contexto} deve ser bool (true ou false), recebeu #${nomeDoTipo(valor)}. Dica: use uma comparação, ex.: x > 0, x == "oi" ou uma variável booleana.`,
        posicao,
      );
    }
    return valor;
  }

  private executarDeclaracao(decl: Declaracao, ambiente: Ambiente): Valor {
    switch (decl.tipo) {
      case "variavel": {
        const valor = decl.inicial ? this.avaliar(decl.inicial, ambiente) : null;
        conferirTipo(decl.anotacao, valor, `variável '${decl.nome}'`, decl.posicao, decl.opcional);
        ambiente.definir(decl.nome, valor, decl.constante, decl.anotacao, decl.posicao, decl.opcional);
        return null;
      }
      case "funcao": {
        const fn: FuncaoJejot = { __funcao: true, decl, ambiente };
        ambiente.definir(decl.nome, fn, false, null, decl.posicao);
        return null;
      }
      case "struct": {
        const tipo: TipoStruct = { __tipoStruct: true, decl };
        ambiente.definir(decl.nome, tipo, false, null, decl.posicao);
        return null;
      }
      case "export": {
        ambiente.obter(decl.nome, decl.posicao);
        this.exportados.add(decl.nome);
        return null;
      }
      case "if": {
        const condicao = this.exigirBooleano(
          this.avaliar(decl.condicao, ambiente),
          "if",
          decl.posicao,
        );
        const alvo = this.alvoConferenciaNone(decl.condicao);
        const executarCom = (corpo: Declaracao[], conferir: boolean): Valor => {
          const antes = new Set(this.conferidos);
          if (conferir && alvo) this.conferidos.add(alvo);
          try {
            return this.executarBloco(corpo, new Ambiente(ambiente));
          } finally {
            this.conferidos = antes;
          }
        };
        // if x != None { usa x }  /  if x == None { ... } else { usa x }
        if (condicao) return executarCom(decl.entao, alvo !== null && !this.ehIgualNone(decl.condicao));
        if (decl.senao) return executarCom(decl.senao, alvo !== null && this.ehIgualNone(decl.condicao));
        return null;
      }
      case "while": {
        while (
          this.exigirBooleano(this.avaliar(decl.condicao, ambiente), "while", decl.posicao)
        ) {
          try {
            this.executarBloco(decl.corpo, new Ambiente(ambiente));
          } catch (e) {
            if (e instanceof SinalBreak) break;
            if (e instanceof SinalContinue) continue;
            throw e;
          }
        }
        return null;
      }
      case "for": {
        const itens = this.iteravel(decl, ambiente);
        for (const item of itens) {
          const escopo = new Ambiente(ambiente);
          escopo.definir(decl.variavel, item, false, null, decl.posicao);
          try {
            this.executarBloco(decl.corpo, escopo);
          } catch (e) {
            if (e instanceof SinalBreak) break;
            if (e instanceof SinalContinue) continue;
            throw e;
          }
        }
        return null;
      }
      case "for-classico": {
        const escopo = new Ambiente(ambiente);
        if (decl.inicio) this.executarDeclaracao(decl.inicio, escopo);
        for (;;) {
          if (
            decl.condicao &&
            !this.exigirBooleano(this.avaliar(decl.condicao, escopo), "for", decl.posicao)
          ) {
            break;
          }
          try {
            this.executarBloco(decl.corpo, new Ambiente(escopo));
          } catch (e) {
            if (e instanceof SinalBreak) break;
            if (!(e instanceof SinalContinue)) throw e;
          }
          if (decl.passo) this.avaliar(decl.passo, escopo);
        }
        return null;
      }
      case "break":
        throw new SinalBreak();
      case "continue":
        throw new SinalContinue();
      case "bloco":
        return this.executarBloco(decl.corpo, new Ambiente(ambiente));
      case "expressao":
        return this.avaliar(decl.expressao, ambiente);
    }
  }

  private iteravel(
    decl: Extract<Declaracao, { tipo: "for" }>,
    ambiente: Ambiente,
  ): Valor[] {
    const expr = decl.iteravel;
    if (expr.tipo === "intervalo") {
      const inicio = this.avaliar(expr.inicio, ambiente);
      const fim = this.avaliar(expr.fim, ambiente);
      if (typeof inicio !== "number" || typeof fim !== "number") {
        throw new ErroJejot("intervalo do for deve ser de números (ex.: 0..10)", decl.posicao);
      }
      const itens: Valor[] = [];
      for (let n = inicio; n < fim; n++) itens.push(n);
      return itens;
    }
    const valor = this.avaliar(expr, ambiente);
    if (Array.isArray(valor)) return [...valor];
    if (typeof valor === "string") return [...valor];
    throw new ErroJejot(
      `for espera array, string ou intervalo, recebeu #${nomeDoTipo(valor)}`,
      decl.posicao,
    );
  }

  private avaliar(expr: Expressao, ambiente: Ambiente, permitirNoneOpcional = false): Valor {
    switch (expr.tipo) {
      case "literal":
        return expr.valor;
      case "variavel":
        return ambiente.obter(
          expr.nome,
          expr.posicao,
          permitirNoneOpcional || this.conferidos.has(expr.nome),
        );
      case "array":
        return expr.elementos.map((e) => this.avaliar(e, ambiente));
      case "intervalo":
        throw new ErroJejot("intervalo `a..b` só pode ser usado no for", expr.posicao);
      case "unaria": {
        const v = this.avaliar(expr.operando, ambiente);
        if (expr.operador === "-") {
          if (typeof v !== "number") {
            throw new ErroJejot(`'-' espera number, recebeu #${nomeDoTipo(v)}`, expr.posicao);
          }
          return -v;
        }
        if (typeof v !== "boolean") {
          throw new ErroJejot(`'!' espera boolean, recebeu #${nomeDoTipo(v)}`, expr.posicao);
        }
        return !v;
      }
      case "logica": {
        const esquerda = this.exigirBooleano(
          this.avaliar(expr.esquerda, ambiente),
          `operador '${expr.operador}'`,
          expr.posicao,
        );
        if (expr.operador === "&&" && !esquerda) return false;
        if (expr.operador === "||" && esquerda) return true;
        return this.exigirBooleano(
          this.avaliar(expr.direita, ambiente),
          `operador '${expr.operador}'`,
          expr.posicao,
        );
      }
      case "binaria":
        return this.binaria(expr, ambiente);
      case "atribuicao":
        return this.atribuicao(expr, ambiente);
      case "chamada":
        return this.chamada(expr, ambiente);
      case "indice": {
        const objeto = this.avaliar(expr.objeto, ambiente);
        const indice = this.avaliar(expr.indice, ambiente);
        if (typeof indice !== "number" || !Number.isInteger(indice)) {
          throw new ErroJejot("índice deve ser um número inteiro", expr.posicao);
        }
        if (Array.isArray(objeto) || typeof objeto === "string") {
          if (indice < 0 || indice >= objeto.length) {
            throw new ErroJejot(
              `índice ${indice} fora do intervalo (tamanho ${objeto.length}). Dica: os índices vão de 0 até ${objeto.length - 1}; use len(...) para conferir.`,
              expr.posicao,
            );
          }
          return objeto[indice];
        }
        throw new ErroJejot(
          `não é possível indexar #${nomeDoTipo(objeto)}`,
          expr.posicao,
        );
      }
      case "campo": {
        const objeto = this.avaliar(expr.objeto, ambiente);
        if (typeof objeto === "object" && objeto !== null && "__struct" in objeto) {
          const valor = objeto.campos.get(expr.campo);
          const chave =
            expr.objeto.tipo === "variavel" ? `${expr.objeto.nome}.${expr.campo}` : null;
          if (
            valor === null &&
            objeto.opcionais.has(expr.campo) &&
            !permitirNoneOpcional &&
            !(chave && this.conferidos.has(chave))
          ) {
            throw new ErroJejot(
              `'${expr.campo}' é opcional e está None. Dica: confira antes de usar: if ${chave ?? expr.campo} != None { ... }`,
              expr.posicao,
            );
          }
          if (valor === undefined) {
            throw new ErroJejot(
              `struct '${objeto.__struct}' não tem campo '${expr.campo}'`,
              expr.posicao,
            );
          }
          return valor;
        }
        throw new ErroJejot(
          `acesso a campo '.${expr.campo}' em #${nomeDoTipo(objeto)}`,
          expr.posicao,
        );
      }
      case "instancia":
        return this.instancia(expr, ambiente);
      case "template": {
        let texto = expr.partes[0] ?? "";
        expr.expressoes.forEach((sub, i) => {
          texto += formatar(this.avaliar(sub, ambiente)) + (expr.partes[i + 1] ?? "");
        });
        return texto;
      }
      case "incremento": {
        const atual = this.avaliar(expr.alvo, ambiente);
        if (typeof atual !== "number") {
          throw new ErroJejot(
            `'${expr.delta === 1 ? "++" : "--"}' só funciona em número, recebeu #${nomeDoTipo(atual)}. Dica: use += 1 numa variável numérica.`,
            expr.posicao,
          );
        }
        const novo = atual + expr.delta;
        this.atribuicao(
          { tipo: "atribuicao", alvo: expr.alvo, operador: "=", valor: { tipo: "literal", valor: novo, posicao: expr.posicao }, posicao: expr.posicao },
          ambiente,
        );
        return expr.prefixo ? novo : atual;
      }
    }
  }

  private binaria(
    expr: Extract<Expressao, { tipo: "binaria" }>,
    ambiente: Ambiente,
  ): Valor {
    const comparandoNone = expr.operador === "==" || expr.operador === "!=";
    const a = this.avaliar(expr.esquerda, ambiente, comparandoNone);
    const b = this.avaliar(expr.direita, ambiente, comparandoNone);
    const op = expr.operador;

    if (op === "==") return this.iguais(a, b);
    if (op === "!=") return !this.iguais(a, b);

    if (op === "+" && (typeof a === "string" || typeof b === "string")) {
      return formatar(a) + formatar(b);
    }

    if (typeof a !== "number" || typeof b !== "number") {
      throw new ErroJejot(
        `operador '${op}' espera number dos dois lados, recebeu #${nomeDoTipo(a)} e #${nomeDoTipo(b)}`,
        expr.posicao,
      );
    }
    switch (op) {
      case "+":
        return a + b;
      case "-":
        return a - b;
      case "*":
        return a * b;
      case "/":
        if (b === 0) throw new ErroJejot("divisão por zero. Dica: confira o divisor antes, ex.: if b != 0 { print(a / b) }.", expr.posicao);
        return a / b;
      case "%":
        if (b === 0) throw new ErroJejot("resto de divisão por zero. Dica: o número depois de % não pode ser 0.", expr.posicao);
        return a % b;
      case "<":
        return a < b;
      case "<=":
        return a <= b;
      case ">":
        return a > b;
      case ">=":
        return a >= b;
      default:
        throw new ErroJejot(`operador desconhecido '${op}'`, expr.posicao);
    }
  }

  private iguais(a: Valor, b: Valor): boolean {
    if (Array.isArray(a) && Array.isArray(b)) {
      return a.length === b.length && a.every((v, i) => this.iguais(v, b[i]));
    }
    return a === b;
  }

  private atribuicao(
    expr: Extract<Expressao, { tipo: "atribuicao" }>,
    ambiente: Ambiente,
  ): Valor {
    let valor = this.avaliar(expr.valor, ambiente);
    if (expr.operador !== "=") {
      const atual = this.avaliar(expr.alvo, ambiente);
      valor = this.operacaoComposta(expr.operador[0], atual, valor, expr.posicao);
    }

    const alvo = expr.alvo;
    if (alvo.tipo === "variavel") {
      ambiente.atribuir(alvo.nome, valor, expr.posicao);
      return valor;
    }
    if (alvo.tipo === "indice") {
      const objeto = this.avaliar(alvo.objeto, ambiente);
      const indice = this.avaliar(alvo.indice, ambiente);
      if (!Array.isArray(objeto)) {
        throw new ErroJejot(
          `atribuição por índice em #${nomeDoTipo(objeto)}`,
          expr.posicao,
        );
      }
      if (typeof indice !== "number" || !Number.isInteger(indice)) {
        throw new ErroJejot("índice deve ser um número inteiro", expr.posicao);
      }
      if (indice < 0 || indice > objeto.length) {
        throw new ErroJejot(
          `índice ${indice} fora do intervalo (tamanho ${objeto.length})`,
          expr.posicao,
        );
      }
      objeto[indice] = valor;
      return valor;
    }
    if (alvo.tipo === "campo") {
      const objeto = this.avaliar(alvo.objeto, ambiente);
      if (typeof objeto === "object" && objeto !== null && "__struct" in objeto) {
        if (!objeto.campos.has(alvo.campo)) {
          throw new ErroJejot(
            `struct '${objeto.__struct}' não tem campo '${alvo.campo}'`,
            expr.posicao,
          );
        }
        conferirTipo(
          objeto.anotacoes.get(alvo.campo) ?? null,
          valor,
          `campo '${alvo.campo}' de '${objeto.__struct}'`,
          expr.posicao,
          objeto.opcionais.has(alvo.campo),
        );
        objeto.campos.set(alvo.campo, valor);
        return valor;
      }
      throw new ErroJejot(
        `atribuição a campo '.${alvo.campo}' em #${nomeDoTipo(objeto)}`,
        expr.posicao,
      );
    }
    throw new ErroJejot("alvo de atribuição inválido", expr.posicao);
  }

  private operacaoComposta(
    op: string,
    a: Valor,
    b: Valor,
    posicao: Posicao,
  ): Valor {
    if (op === "+" && (typeof a === "string" || typeof b === "string")) {
      return formatar(a) + formatar(b);
    }
    if (typeof a !== "number" || typeof b !== "number") {
      throw new ErroJejot(
        `operador '${op}=' espera number dos dois lados, recebeu #${nomeDoTipo(a)} e #${nomeDoTipo(b)}`,
        posicao,
      );
    }
    if (op === "+") return a + b;
    if (op === "-") return a - b;
    if (op === "*") return a * b;
    if (b === 0) throw new ErroJejot("divisão por zero", posicao);
    return a / b;
  }

  private chamada(
    expr: Extract<Expressao, { tipo: "chamada" }>,
    ambiente: Ambiente,
  ): Valor {
    const alvo = this.avaliar(expr.funcao, ambiente);
    const args = expr.argumentos.map((a) => this.avaliar(a, ambiente));

    if (typeof alvo === "object" && alvo !== null && "__nativa" in alvo) {
      const [min, max] = alvo.aridade;
      if (args.length < min || args.length > max) {
        throw new ErroJejot(
          `'${alvo.nome}' espera ${min === max ? min : `${min} a ${max}`} argumento(s), recebeu ${args.length}`,
          expr.posicao,
        );
      }
      return alvo.chamar(args, expr.posicao);
    }

    if (typeof alvo === "object" && alvo !== null && "__funcao" in alvo) {
      const { decl } = alvo;
      const obrigatorios = decl.parametros.filter((param) => !param.opcional).length;
      if (args.length < obrigatorios || args.length > decl.parametros.length) {
        throw new ErroJejot(
          `função '${decl.nome}' espera ${obrigatorios === decl.parametros.length ? obrigatorios : `${obrigatorios} a ${decl.parametros.length}`} argumento(s), recebeu ${args.length}. Dica: confira a chamada ${decl.nome}(${decl.parametros.map((param) => param.nome + (param.opcional ? "?" : "")).join(", ")}).`,
          expr.posicao,
        );
      }
      const escopo = new Ambiente(alvo.ambiente);
      decl.parametros.forEach((param, i) => {
        const valor = i < args.length ? args[i] : null;
        conferirTipo(
          param.anotacao,
          valor,
          `parâmetro '${param.nome}' de '${decl.nome}'`,
          expr.posicao,
          param.opcional,
        );
        escopo.definir(param.nome, valor, false, param.anotacao, param.posicao, param.opcional);
      });
      // Sem 'return': a última expressão do corpo é o retorno.
      // if/else no fim devolve o valor do ramo executado.
      let retorno: Valor = null;
      try {
        retorno = this.executarBloco(decl.corpo, escopo);
      } catch (e) {
        if (e instanceof SinalBreak || e instanceof SinalContinue) {
          throw new ErroJejot("'break'/'continue' fora de um laço", expr.posicao);
        }
        throw e;
      }
      conferirTipo(decl.retorno, retorno, `retorno de '${decl.nome}'`, expr.posicao);
      return retorno;
    }

    throw new ErroJejot(
      `tentativa de chamar #${nomeDoTipo(alvo)} como função`,
      expr.posicao,
    );
  }

  private instancia(
    expr: Extract<Expressao, { tipo: "instancia" }>,
    ambiente: Ambiente,
  ): Valor {
    const tipo = ambiente.obter(expr.struct, expr.posicao);
    if (typeof tipo !== "object" || tipo === null || !("__tipoStruct" in tipo)) {
      throw new ErroJejot(`'${expr.struct}' não é uma struct`, expr.posicao);
    }
    const campos = new Map<string, Valor>();
    const declarados = new Map(tipo.decl.campos.map((c) => [c.nome, c]));

    for (const campo of expr.campos) {
      const decl = declarados.get(campo.nome);
      if (!decl) {
        throw new ErroJejot(
          `struct '${expr.struct}' não tem campo '${campo.nome}'`,
          campo.posicao,
        );
      }
      if (campos.has(campo.nome)) {
        throw new ErroJejot(`campo '${campo.nome}' repetido`, campo.posicao);
      }
      const valor = this.avaliar(campo.valor, ambiente);
      conferirTipo(
        decl.anotacao,
        valor,
        `campo '${campo.nome}' de '${expr.struct}'`,
        campo.posicao,
        decl.opcional,
      );
      campos.set(campo.nome, valor);
    }
    for (const campo of tipo.decl.campos) {
      if (!campos.has(campo.nome)) {
        if (campo.opcional) {
          campos.set(campo.nome, null);
          continue;
        }
        throw new ErroJejot(
          `falta o campo '${campo.nome}' ao criar '${expr.struct}'. Dica: inclua ${campo.nome}: valor dentro das chaves, ou declare o campo como opcional: ${campo.nome} ?tipo.`,
          expr.posicao,
        );
      }
    }
    // Mantém a ordem de declaração dos campos
    const ordenados = new Map<string, Valor>();
    for (const campo of tipo.decl.campos) ordenados.set(campo.nome, campos.get(campo.nome)!);
    const anotacoes = new Map(tipo.decl.campos.map((c) => [c.nome, c.anotacao]));
    const opcionais = new Set(
      tipo.decl.campos.filter((c) => c.opcional).map((c) => c.nome),
    );
    return { __struct: expr.struct, campos: ordenados, anotacoes, opcionais };
  }
}
