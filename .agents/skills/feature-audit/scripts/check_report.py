"""Confere as seções e a matriz de pilares do relatório Markdown, em leitura."""

import argparse
from collections import Counter
from pathlib import Path
import re
import sys


STATUSES = {
    "SATISFATÓRIO", "NECESSITA MELHORIAS", "INSATISFATÓRIO",
    "NÃO VERIFICADO", "NÃO APLICÁVEL",
}
SCORES = ["P0", "P1", "P2", "P3"]


def report_lines(markdown):
    fence = ""
    commented = False
    for line in markdown.splitlines():
        marker = re.match(r"^ {0,3}(`{3,}|~{3,})(.*)$", line)
        if fence:
            if marker and marker[1].startswith(fence) and not marker[2].strip():
                fence = ""
            continue
        if marker and not commented:
            fence = marker[1]
            continue

        # Preserve delimitadores citados em código inline. Comentários não renderizam.
        visible = []
        for token in re.split(r"(`+[^`]*`+|<!--|-->)", line):
            if token == "<!--":
                commented = True
            elif token == "-->" and commented:
                commented = False
            elif not commented:
                visible.append(token)
        yield "".join(visible).strip()


def cells(line):
    return [cell.strip().strip("*").strip() for cell in re.split(r"(?<!\\)\|", line.strip("|"))]


def check(markdown):
    sections = []
    tables = []
    rows = []
    for line in report_lines(markdown):
        heading = re.match(r"^##\s+(\d+)\.\s+\S", line)
        if heading:
            sections.append(int(heading[1]))
        if sections[-1:] == [6] and line.startswith("|"):
            if not rows:
                tables.append(rows)
            rows.append(cells(line))
        else:
            rows = []

    errors = []
    if sections != list(range(1, 17)):
        errors.append("Use as 16 seções numeradas em ordem, uma vez cada.")

    # Somente a matriz possui as colunas de identificação, estado e severidades.
    required = ["Pilar", "Status", *SCORES, "Avaliação técnica"]
    aliases = {"Estado": "Status", "Fundamentação": "Avaliação técnica", "Justificativa": "Avaliação técnica"}
    for table in tables:
        header = [aliases.get(col, col) for col in table[0]]
        if all(col in header for col in required):
            break
    else:
        return errors + ["Na seção 6, preserve as colunas " + ", ".join(required) + "."]

    if (len(table) < 2 or len(table[1]) != len(header)
            or not all(re.fullmatch(r":?-{3,}:?", cell) for cell in table[1])):
        return errors + ["Inclua a linha delimitadora Markdown logo abaixo do cabeçalho da matriz."]

    seen = Counter()
    id_index = header.index("Pilar")
    for row in table[2:]:
        if len(row) <= id_index:
            continue
        match = re.match(r"^P?(\d{1,2})\b", row[id_index])
        if not match:
            continue
        pillar = int(match[1])
        seen[pillar] += 1
        if len(row) != len(header):
            errors.append(f"P{pillar:02} tem quantidade de células diferente do cabeçalho.")
            continue
        values = dict(zip(header, row))
        if values["Status"].upper() not in STATUSES or not values["Avaliação técnica"]:
            errors.append(f"P{pillar:02} precisa de estado permitido e avaliação técnica.")
        if any(not re.fullmatch(r"[0-9]+", values[col]) for col in SCORES):
            errors.append(f"P{pillar:02} precisa de quatro contagens inteiras não negativas.")
    if seen != Counter(range(1, 21)):
        errors.append("Inclua uma linha para cada pilar de P01 a P20, sem duplicatas.")
    return errors


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("arquivo", help="Caminho do relatório ou - para entrada padrão")
    source = parser.parse_args().arquivo
    try:
        markdown = sys.stdin.read() if source == "-" else Path(source).read_text(encoding="utf-8")
    except (OSError, UnicodeError):
        parser.exit(2, "Não foi possível ler o relatório como texto UTF-8.\n")
    errors = check(markdown)
    if errors:
        parser.exit(1, "\n".join(errors) + "\n")
    print("16 seções numeradas e matriz estrutural de 20 pilares conferidas.")


if __name__ == "__main__":
    main()
