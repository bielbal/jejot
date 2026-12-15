import { test } from "node:test";
import assert from "node:assert/strict";
import { executarFonte, ErroJejot } from "../src/index.ts";

/** Executa e devolve linhas impressas. */
function rodar(fonte: string): string[] {
  const linhas: string[] = [];
  executarFonte(fonte, { imprimir: (l) => linhas.push(l) });
  return linhas;
}

test("aritmética e precedência", () => {
  assert.deepEqual(rodar("print(2 + 3 * 4)"), ["14"]);
  assert.deepEqual(rodar("print((2 + 3) * 4)"), ["20"]);
  assert.deepEqual(rodar("print(10 % 3, 7 / 2, -5)"), ["1 3.5 -5"]);
});

test("strings, concatenação e comentários", () => {
  const fonte = `
    // comentário de linha
    /* comentário
       de bloco */
    let nome string = "Biel"
    print("Olá, " + nome + "!")
    print('aspas simples')
  `;
  assert.deepEqual(rodar(fonte), ["Olá, Biel!", "aspas simples"]);
});

test("variáveis, const e atribuição composta", () => {
  const fonte = `
    let x number = 1
    x += 4
    x *= 2
    const pi = 3.14
    print(x, pi)
  `;
  assert.deepEqual(rodar(fonte), ["10 3.14"]);
});

test("if/else, while, for com intervalo e array", () => {
  const fonte = `
    let soma = 0
    for i in 1..6 { soma += i }
    print(soma)
    let n = 0
    while n < 3 { n += 1 }
    print(n)
    if soma > 10 { print("grande") } else { print("pequeno") }
    for fruta in ["maçã", "banana"] { print(fruta) }
  `;
  assert.deepEqual(rodar(fonte), ["15", "3", "grande", "maçã", "banana"]);
});

test("break e continue", () => {
  const fonte = `
    for i in 0..10 {
      if i == 2 { continue }
      if i == 4 { break }
      print(i)
    }
  `;
  assert.deepEqual(rodar(fonte), ["0", "1", "3"]);
});

test("funções, recursão e retorno tipado", () => {
  const fonte = `
    fn fib(n number) number {
      if n < 2 { n } else { fib(n - 1) + fib(n - 2) }
    }
    print(fib(10))
  `;
  assert.deepEqual(rodar(fonte), ["55"]);
});

test("arrays: literal, índice, push, len e atribuição", () => {
  const fonte = `
    let xs array = [10, 20, 30]
    xs[1] = 99
    push(xs, 40)
    print(xs, len(xs), xs[0])
  `;
  assert.deepEqual(rodar(fonte), ["[10, 99, 30, 40] 4 10"]);
});

test("struct do esboço original com export &ast", () => {
  const fonte = `
    struct ast {
        fileName string
        expressions array
    }
    export &ast
    let programa ast = ast { fileName: "main.jj", expressions: ["print"] }
    print(programa.fileName, len(programa.expressions))
    programa.fileName = "outro.jj"
    print(programa.fileName)
  `;
  assert.deepEqual(rodar(fonte), ["main.jj 1", "outro.jj"]);
});

test("operadores lógicos e de comparação", () => {
  assert.deepEqual(rodar("print(1 < 2 && 3 >= 3, false || true, !false)"), [
    "true true true",
  ]);
  assert.deepEqual(rodar("print([1, 2] == [1, 2], 1 != 2)"), ["true true"]);
});

test("escopo e closure", () => {
  const fonte = `
    let x = 1
    fn contador() {
      let c = 0
      fn inc() { c += 1
                 c }
      inc
    }
    let f = contador()
    print(f(), f(), x)
  `;
  assert.deepEqual(rodar(fonte), ["1 2 1"]);
});

test("erro de tipo em variável anotada", () => {
  assert.throws(
    () => rodar('let idade number = "vinte"'),
    (e: unknown) =>
      e instanceof ErroJejot && /esperado number, recebido string/.test(e.message),
  );
});

test("erro de tipo em parâmetro, retorno e campo de struct", () => {
  assert.throws(() => rodar('fn f(n number) { n }\nprint(f("x"))'), ErroJejot);
  assert.throws(() => rodar('fn f() number { "x" }\nprint(f())'), ErroJejot);
  assert.throws(
    () => rodar("struct p { x number }\nlet a = p { x: \"x\" }"),
    ErroJejot,
  );
});

test("erros em português com linha e coluna", () => {
  assert.throws(
    () => rodar("let x = 1\nprint(y)"),
    (e: unknown) =>
      e instanceof ErroJejot &&
      /linha 2, coluna 7/.test(e.message) &&
      /'y' não declarada/.test(e.message),
  );
  assert.throws(() => rodar("print(1 / 0)"), /divisão por zero/);
  assert.throws(() => rodar("let xs = [1]\nprint(xs[5])"), /fora do intervalo/);
  assert.throws(() => rodar("const x = 1\nx = 2"), /constante/);
});

test("erro de sintaxe", () => {
  assert.throws(() => rodar("let = 3"), ErroJejot);
  assert.throws(() => rodar('print("sem fechar)'), /string não fechada/);
  assert.throws(() => rodar("export ast"), /export &nome/);
});

test("iniciante estilo JavaScript: function, console.log, template, for clássico, ++", () => {
  const fonte = `
    function dobro(x) { x * 2 }
    let nome = "Biel"
    console.log(\`Olá, \${nome}! dobro de 21 é \${dobro(21)}\`)
    for (let i = 0; i < 3; i++) { print(i) }
    let n = 5
    print(n++, ++n)
  `;
  assert.deepEqual(rodar(fonte), [
    "Olá, Biel! dobro de 21 é 42",
    "0",
    "1",
    "2",
    "5 7",
  ]);
});

test("tipos C#/PHP: int, float, bool, nullable e genéricos", () => {
  const fonte = `
    let idade int = 20
    let altura float = 1.75
    let ativo bool = true
    let apelido ?string = null
    let notas array<#int> = [10, 9, 8]
    let matriz array<#array<#string>> = [["a"], ["b", "c"]]
    print(idade, altura, ativo, notas, matriz)
  `;
  assert.deepEqual(rodar(fonte), [
    '20 1.75 true [10, 9, 8] [["a"], ["b", "c"]]',
  ]);
  assert.throws(() => rodar("let x int = 1.5"), /esperado int, recebido float/);
  assert.throws(() => rodar('let xs array<#int> = [1, "dois"]'), ErroJejot);
  assert.throws(() => rodar("let nome string = null"), /nome \?string/);
});

test("retorno int e void, apelidos number/#boolean", () => {
  const fonte = `
    fn soma(a int, b int) int { a + b }
    fn mostrar(t string) void { print(t) }
    let x number = 2.5
    let ok boolean = true
    mostrar("oi")
    print(soma(2, 3), x, ok)
  `;
  assert.deepEqual(rodar(fonte), ["oi", "5 2.5 true"]);
  assert.throws(() => rodar("fn f() void { 1 }\nf()"), /esperado void/);
  assert.throws(() => rodar('fn f() int { "x" }\nf()'), ErroJejot);
});

test("conversões explícitas int/float/string/bool", () => {
  assert.deepEqual(
    rodar('print(int("42") + 1, int(3.9), float("1.5"), string(7), bool(0), bool("true"))'),
    ["43 3 1.5 7 false true"],
  );
  assert.throws(() => rodar('print(int("abc"))'), /int\(\) não sabe converter/);
});

test("erros didáticos explicam como corrigir", () => {
  assert.throws(() => rodar("print(idade)"), /Dica: declare antes com let idade/);
  assert.throws(() => rodar("let nome = 1\nprint(nomes)"), /você quis dizer 'nome'/);
  assert.throws(() => rodar("if 1 { print(1) }"), /condição do if deve ser bool/);
  assert.throws(() => rodar('let x int = "3"'), /use int\(valor\)/);
});

test("bloco depois de comparação não vira struct", () => {
  assert.deepEqual(
    rodar("let idade = 20\nlet limite = 18\nif idade >= limite { print(\"ok\") }"),
    ["ok"],
  );
});

test("tipagem limpa nome tipo e None", () => {
  const fonte = `
    let idade int = 20
    let notas array<int> = [7, 8, 9]
    let apelido ?string = None
    struct pessoa { nome string
                    idade int }
    fn soma(a int, b int) int { a + b }
    fn mostrar(t string) void { print(t) }
    let p pessoa = pessoa { nome: "Biel", idade: idade }
    mostrar(p.nome)
    print(soma(2, 3), notas, p.idade)
  `;
  assert.deepEqual(rodar(fonte), ["Biel", "5 [7, 8, 9] 20"]);
  assert.throws(() => rodar('let idade int = "vinte"'), /esperado int, recebido string/);
  assert.throws(() => rodar("let notas array<int> = [7, 8.5]"), ErroJejot);
  assert.throws(() => rodar("let nome string = None"), /nome \?string/);
  // sem tipo e forma curta tipo continuam válidos
  assert.deepEqual(rodar("let x = 1\nlet y int = 2\nprint(x + y)"), ["3"]);
});

test("opcional nome ?tipo: variável, parâmetro e campo de struct", () => {
  const fonte = `
    let apelido ?string
    fn sauda(nome ?string) string {
      if nome != None {
        "Oi, " + nome
      } else {
        "Oi!"
      }
    }
    struct pessoa {
      nome string
      apelido ?string
    }
    let p = pessoa { nome: "Biel" }
    print(sauda(), sauda("Biel"))
    if apelido == None { print("sem apelido") }
    if p.apelido != None { print(p.apelido) } else { print("pessoa sem apelido") }
    apelido = "bal"
    print(apelido)
  `;
  assert.deepEqual(rodar(fonte), [
    "Oi! Oi, Biel",
    "sem apelido",
    "pessoa sem apelido",
    "bal",
  ]);
  // usar opcional None sem tratar: erro didático
  assert.throws(
    () => rodar("let apelido ?string\nprint(apelido)"),
    /'apelido' é opcional e está None.*if apelido != None/,
  );
  assert.throws(
    () => rodar("struct p { apelido ?string }\nlet a = p {}\nprint(a.apelido)"),
    /é opcional e está None/,
  );
  // sem return: conferir com if/else libera o uso no ramo certo
  assert.deepEqual(
    rodar(`
      fn mostra(nome ?string) {
        if nome != None { print(nome) }
      }
      mostra()
      mostra("Biel")
    `),
    ["Biel"],
  );
});

test("legado aceito: as tipo, nome? as tipo e #tipo", () => {
  assert.deepEqual(
    rodar("let a as int = 1\nlet b #int = 2\nlet c? as string = \"x\"\nprint(a + b, c)"),
    ["3 x"],
  );
});

test("sem return: última expressão é o retorno", () => {
  assert.deepEqual(
    rodar("fn soma(a int, b int) int { a + b }\nprint(soma(2, 3))"),
    ["5"],
  );
  assert.deepEqual(
    rodar("fn maior(a, b) { if a > b { a } else { b } }\nprint(maior(7, 3), maior(1, 9))"),
    ["7 9"],
  );
  assert.throws(
    () => rodar("fn f() { return 1 }"),
    /'return' não existe na jejot.*última expressão/,
  );
});
