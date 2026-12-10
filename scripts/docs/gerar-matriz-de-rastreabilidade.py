#!/usr/bin/env python3
"""Gera docs/00-controle/matriz-de-rastreabilidade.md a partir dos requisitos funcionais.

Uso, na raiz do repositório:
    python3 scripts/docs/gerar-matriz-de-rastreabilidade.py

Lê os títulos `### RF-nnn`, as linhas `- **Fase:**` e `- **Regras:**` de
docs/02-requisitos/requisitos-funcionais.md, liga cada RF ao épico pela faixa
(docs/00-controle/README.md e docs/01-produto/roadmap-e-backlog.md), aos
processos ponta a ponta que o citam (docs/08-processos/processos-de-atendimento.md),
às telas de docs/11-design/mapa-de-telas.md e às specs de specs/.

Spec com a seção "## Rastreabilidade com os requisitos de produto" é ligada só
aos RF da coluna "RF de produto" dessa seção, com a cobertura da coluna
"Cobertura" (`total`, `parcial (servidor; tela pendente)` ou `parcial`); na
matriz, as duas formas parciais aparecem como "spec nnnn (parcial)". Spec sem
a seção é ligada a todo `RF-nnn` citado no texto, como cobertura não declarada.
"""
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
RF_ARQ = RAIZ / "docs/02-requisitos/requisitos-funcionais.md"
PA_ARQ = RAIZ / "docs/08-processos/processos-de-atendimento.md"
SAIDA = RAIZ / "docs/00-controle/matriz-de-rastreabilidade.md"
MAPA_TELAS = RAIZ / "docs/11-design/mapa-de-telas.md"

EPICOS = [
    (1, 49, "EP-04"), (50, 79, "EP-05"), (80, 109, "EP-06"), (110, 129, "EP-07"),
    (130, 159, "EP-08"), (160, 179, "EP-09"), (180, 199, "EP-10"), (200, 219, "EP-11"),
    (220, 249, "EP-12"), (250, 279, "EP-13"), (280, 299, "EP-14"), (300, 319, "EP-16"),
    (320, 369, "EP-17"), (370, 399, "EP-15"), (400, 419, "EP-19"), (420, 439, "EP-18"),
]


def epico(n: int) -> str:
    for ini, fim, ep in EPICOS:
        if ini <= n <= fim:
            return ep
    return "não se aplica"


def processos_por_rf() -> dict:
    """Mapeia RF-nnn para os processos PA-nn que o citam."""
    mapa: dict = {}
    if not PA_ARQ.exists():
        return mapa
    atual = None
    for linha in PA_ARQ.read_text(encoding="utf-8").splitlines():
        m = re.match(r"^#+ .*?(PA-\d+)", linha)
        if m:
            atual = m.group(1)
        if atual:
            for rf in re.findall(r"RF-(\d{3})(?: a RF-(\d{3}))?", linha):
                ini = int(rf[0])
                fim = int(rf[1]) if rf[1] else ini
                if fim - ini > 5:
                    continue
                for n in range(ini, fim + 1):
                    mapa.setdefault(n, set()).add(atual)
    return mapa


def telas_por_rf() -> dict:
    """Lê o mapa de telas da Fase 3, se existir, e mapeia RF para TELA.

    Formato esperado em docs/11-design/mapa-de-telas.md: a tabela principal
    tem cabeçalho começando por `| ID | Tela |` e uma coluna `RF`. Só essa
    tabela é lida: cada linha cuja primeira célula é `TELA-nnn` liga a tela
    aos RF citados na célula da coluna RF. As outras seções do mapa
    (divergências, RF sem tela) citam TELA e RF na mesma linha sem que isso
    seja uma ligação, por isso ficam de fora. `RNF-nnn` não conta como RF.
    """
    mapa: dict = {}
    if not MAPA_TELAS.exists():
        return mapa
    col_rf = None
    for linha in MAPA_TELAS.read_text(encoding="utf-8").splitlines():
        celulas = [c.strip() for c in linha.strip().strip("|").split("|")]
        if col_rf is None:
            if linha.startswith("| ID | Tela |") and "RF" in celulas:
                col_rf = celulas.index("RF")
            continue
        if not linha.startswith("|"):
            break
        if not re.fullmatch(r"TELA-\d{3}", celulas[0]) or len(celulas) <= col_rf:
            continue
        for rf in re.findall(r"(?<![A-Z])RF-(\d{3})", celulas[col_rf]):
            mapa.setdefault(int(rf), set()).add(celulas[0])
    return mapa


SECAO_RASTREABILIDADE = "## Rastreabilidade com os requisitos de produto"
COBERTURAS = {"total": "", "parcial (servidor; tela pendente)": " (parcial)", "parcial": " (parcial)"}


def ligacoes_da_secao(arq: Path, texto: str) -> dict:
    """Lê a tabela da seção de rastreabilidade de uma spec.

    A seção vai do título exato até o próximo `## ` ou o fim do arquivo. Da
    tabela, só contam as colunas "RF de produto" (um `RF-nnn` por linha) e
    "Cobertura"; a observação pode citar outros RF sem criar ligação. RF
    desconhecido, cobertura fora da lista ou RF repetido na mesma spec param
    o gerador.
    """
    linhas = texto.split("\n")
    ini = linhas.index(SECAO_RASTREABILIDADE) + 1
    mapa: dict = {}
    col_rf = col_cob = None
    for linha in linhas[ini:]:
        if linha.startswith("## "):
            break
        if not linha.startswith("|"):
            continue
        celulas = [c.strip() for c in linha.strip().strip("|").split("|")]
        if col_rf is None:
            if "RF de produto" in celulas and "Cobertura" in celulas:
                col_rf, col_cob = celulas.index("RF de produto"), celulas.index("Cobertura")
            continue
        if set(linha.replace("|", "").strip()) <= {"-", " "}:
            continue
        m = re.fullmatch(r"RF-(\d{3})", celulas[col_rf])
        if not m:
            raise SystemExit(f"{arq.name}: célula de RF inválida: {celulas[col_rf]!r}")
        n = int(m.group(1))
        if celulas[col_cob] not in COBERTURAS:
            raise SystemExit(f"{arq.name}: cobertura inválida para RF-{n:03d}: {celulas[col_cob]!r}")
        if n in mapa:
            raise SystemExit(f"{arq.name}: RF-{n:03d} repetido na seção de rastreabilidade")
        mapa[n] = celulas[col_cob]
    if col_rf is None:
        raise SystemExit(f"{arq.name}: seção de rastreabilidade sem a tabela esperada")
    return mapa


def specs_por_rf(rfs_conhecidos: set) -> dict:
    """Mapeia número do RF para {spec: sufixo de cobertura}.

    Spec com a seção de rastreabilidade: só os RF da tabela, com o sufixo
    " (parcial)" quando a cobertura não é `total`. Spec sem a seção: todo
    `RF-nnn` citado no texto (identificadores locais como `RF-A01` e
    `RNF-nnn` não contam), sem sufixo.
    """
    mapa: dict = {}
    pasta = RAIZ / "specs"
    if not pasta.exists():
        return mapa
    for arq in sorted(pasta.glob("[0-9][0-9][0-9][0-9]-*.md")):
        spec = arq.name[:4]
        texto = arq.read_text(encoding="utf-8")
        if SECAO_RASTREABILIDADE in texto.split("\n"):
            for n, cobertura in ligacoes_da_secao(arq, texto).items():
                if n not in rfs_conhecidos:
                    raise SystemExit(f"{arq.name}: RF-{n:03d} não existe em {RF_ARQ.relative_to(RAIZ)}")
                mapa.setdefault(n, {})[spec] = COBERTURAS[cobertura]
        else:
            for rf in re.findall(r"(?<![A-Z])RF-(\d{3})(?!\d)", texto):
                mapa.setdefault(int(rf), {})[spec] = ""
    return mapa


def main() -> None:
    texto = RF_ARQ.read_text(encoding="utf-8")
    blocos = re.split(r"^### (?=RF-\d{3})", texto, flags=re.M)[1:]
    rfs = {int(b[3:6]) for b in blocos}
    pa = processos_por_rf()
    telas = telas_por_rf()
    specs = specs_por_rf(rfs)
    linhas = []
    for b in blocos:
        cab = b.splitlines()[0]
        m = re.match(r"RF-(\d{3})\s+(.*)", cab)
        n, titulo = int(m.group(1)), m.group(2).strip()
        fase = re.search(r"- \*\*Fase:\*\*\s*(.+)", b)
        regras = re.search(r"- \*\*Regras:\*\*\s*(.+)", b)
        fase = fase.group(1).strip() if fase else "a definir"
        rns = sorted(set(re.findall(r"RN-\d{3}", regras.group(1)))) if regras else []
        rn_txt = ", ".join(rns) if rns else "sem regra específica"
        pa_txt = ", ".join(sorted(pa.get(n, []))) or "não se aplica"
        tela_txt = ", ".join(sorted(telas.get(n, []))) or "Fase 3"
        sp = sorted(specs.get(n, {}).items())
        spec_txt = ", ".join(f"spec {x}{suf}" for x, suf in sp) or "Fase 5"
        teste_txt = ", ".join(f"CT da spec {x}" for x, _ in sp) or "Fase 5"
        linhas.append(f"| RF-{n:03d} | {titulo} | {fase} | {rn_txt} | {epico(n)} | {pa_txt} | {spec_txt} | {tela_txt} | {teste_txt} |")
    total = len(linhas)
    mvp = sum(1 for l in linhas if "| MVP |" in l)
    cab = f"""# Matriz de rastreabilidade

Liga cada requisito funcional às regras de negócio, ao épico do backlog, aos processos ponta a ponta, à spec, à tela e ao teste. **Arquivo gerado**: não edite à mão. Para regenerar, na raiz do repositório:

```bash
python3 scripts/docs/gerar-matriz-de-rastreabilidade.py
```

A fonte é `docs/02-requisitos/requisitos-funcionais.md` (títulos, fase e regras), `docs/01-produto/roadmap-e-backlog.md` (épicos por faixa), `docs/08-processos/processos-de-atendimento.md` (processos PA), `docs/11-design/mapa-de-telas.md` (telas) e as specs `specs/<nnnn>-<slug>.md`.

Coluna Spec: a spec que tem a seção "Rastreabilidade com os requisitos de produto" liga só os RF da tabela dessa seção; "spec nnnn (parcial)" quer dizer cobertura `parcial` ou `parcial (servidor; tela pendente)`, com o motivo na observação da spec, e "spec nnnn" sem marca quer dizer `total`. A spec sem essa seção liga todo `RF-nnn` que cita, sem declarar a cobertura. "Fase 5" quer dizer que nenhuma spec liga o RF ainda. A coluna Teste aponta para os casos de teste (`CT-...`) da spec ligada.

Total: {total} requisitos, {mvp} no MVP.

| RF | Título | Fase | Regras | Épico | Processos | Spec | Tela | Teste |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
"""
    SAIDA.write_text(cab + "\n".join(linhas) + "\n", encoding="utf-8")
    print(f"{total} requisitos gravados em {SAIDA.relative_to(RAIZ)}")


if __name__ == "__main__":
    main()
