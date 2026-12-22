#!/usr/bin/env python3
"""Gera dados/locais.json a partir da base pública do CNES (Ministério da Saúde).

Uso:
  python3 ferramentas/gerar_locais.py cnes_estabelecimentos.csv municipios.csv

Fontes:
  CNES       https://s3.sa-east-1.amazonaws.com/ckan.saude.gov.br/CNES/cnes_estabelecimentos_csv.zip
  Municípios https://raw.githubusercontent.com/kelvins/municipios-brasileiros/main/csv/municipios.csv

As rotas do app são feitas por nome e endereço, porque várias coordenadas do CNES
apontam para outro lugar. Elas servem só para estimar distância e tempo, depois de
conferidas com as dos estabelecimentos vizinhos (mesmo CEP ou mesmo bairro).
"""
import collections, csv, datetime, json, math, os, re, statistics, sys

ORIGEM = (-23.4205, -51.9333)          # Maringá
RAIO_KM = 185                          # em linha reta; dá aproximadamente 3h de carro
UF = {"41": "PR", "35": "SP", "50": "MS"}
HOSPITALARES = {"5": "hospital", "7": "hospital", "15": "hospital", "62": "dia",
                "20": "pa", "21": "pa", "73": "pa"}
SEM_PLANTAO = re.compile(r"PENITENC|CENSE|DETENCAO|CADEIA|CUSTODIA|REINTEGRACAO|LAR |RECANTO|TERAPEUTICO|"
                         r"RENASCER|VIRTUDES|LORIS|SERTIL|ODONTO|CENTRAL DE AMBULANCIA")
CLINICAS_COM_PA = re.compile(r"^(PRONTO ATENDIMENTO|UBS|CIAS|AMBULATORIO MUN)")

ACENTOS = """
Abílio Abraão Adão Água Agrícola Aliança Álvares Amapá Amaporã Américas Anastácio Andirá André Angélica Ângelo
Anísio Antônio Aparício Apucarana Araçaju Arapuã Araucária Araucárias Araújo Área Aristóteles Armazém Assaí Assembleia
Assistência Associação Atenção Aurélio Avaí Azaleias Bárbara Barão Basílio Básica Beltrão Bitencourt Bolívia Bonifácio
Borrazópolis Brandão Brasília Brigagão Café Caiuá Calábria Califórnia Camarão Cambé Canadá Canaã Câncer Cândido
Carajás Catuaí Cássia Cecília Cel Centenário César Ciência Círurgia Cirúrgica Cívico Cláudia Clínica Clínicas Clotário
Colégio Conceição Constituição Coração Cornélio Cristóvão Cruzália Curiúva Diagnósticos Doença Dória Educação Elísia
Emergência Emergências Emília Emílio Emilianópolis Epitácio Érico Espírita Espírito Estádio Estância Estratégia
Eugênio Eurípedes Evangélico Expedicionários Família Fátima Fazenda Feijó Félix Flórida Fundação Garcês Gaúcha Getúlio
Glória Goioerê Gonçalves Graças Guaporé Gusmão Hélio Hercules Higienópolis Horizonte Hortências Iepê Ibiporã Ignácio
Imbaú Independência Índios Inês Ipanema Itaguajé Itambaracá Itaúna Ivaí Ivaiporã Ivaté Jacaré Janiópolis Japurá
Jaú Jerônimo João José Júlio Júnior Jussara Leópolis Lidianópolis Londrina Lourenço Lucília Lúcia Luís Lupionópolis
Mãe Mamborê Mandaguaçu Marajó Maracaí Marçal Marcílio Março Marília Marilândia Maringá Mário Martinópolis Médic Médica Médicas
Médico Médicos Misericórdia Moisés Monções Mônica Mourão Nações Nazaré Negrão Núcleo Odília Oftalmológica
Oftalmológico Olegário Olímpia Olímpio Operária Orquídeas Osório Otacílio Otávio Otália Paiçandu Paraguaçu Paraíso Paraná
Paranavaí Petrópolis Piauí Pirapó Pólo Praça Pública Público Primária Proença Procópio Próspera Providência Psiquiátrico
Quatá Reabilitação Rebouças República Ribeirão Rocio Rolândia Rondônia Sabará Sabáudia São Saída Santíssima Santarém Saúde
Sebastião Sérgio Sertanópolis Serviços Sílvia Silvério Simão Simões Sônia Suíça Tarumã Telêmaco Teófilo Tomé Três Uraí
Ubá Ubiratã Uningá Unidade Urgência Uroclínica Venâncio Veríssimo Vítor Visão Vitória Vítreo Universitário Itapoã
Beneficência Ambulatório Vila Fênix Ângulo Provisão Reprodução Criança Coração Palácio Constantinópolis Independente
Pediátrico Plástica Iguaçu Goiás Inácio Atlântico Jataí Paraíba Tibagi Antônia Verônica Sofia Oftalmologia Ortopedia Agrovila Florínea Floraí Pérola Perobal Cruzeiro Maternidade Hospitalar Tião Açucenas
""".split()
SIGLAS = set("SMS UPA UBS PSF ESF NIS HNSG HCL HMM HMAP HZN HZS ISCAL ISI IDF IOA IAM HO SOS PAI PAM APS SAMU BR PR SC XV XI II III IV V VI IX CIS "
             "PAC CIASU UOPECCAN HONPAR UAPSF UTI KM CEGEN HONORP PAS NOROSPAR FUNDHOSPAR ASCAU".split())
MINUSCULAS = set("de da do das dos e em a o ao na no della di".split())
EXPANDE = {"AV": "Av.", "AVN": "Av.", "AVENIDA": "Av.", "AVENDIA": "Av.", "R": "Rua", "PCA": "Praça", "PC": "Praça", "PRCA": "Praça", "DR": "Dr.",
           "DRA": "Dra.", "PREF": "Pref.", "PRES": "Pres.", "PROF": "Prof.", "PROFA": "Profa.", "ENG": "Eng.", "GOV": "Gov.",
           "JD": "Jardim", "PQ": "Parque", "VL": "Vila", "CJ": "Conjunto", "CONJ": "Conjunto", "MUN": "Municipal", "MUNICPAL": "Municipal", "REG": "Regional",
           "HOSP": "Hospital", "MAT": "Maternidade", "SRA": "Sra.", "NSRA": "N. Sra.", "HS": "h", "HRS": "h", "ROD": "Rod.",
           "VER": "Ver.", "JR": "Jr.", "MGA": "Maringá", "SAUDEROLANDIA": "Saúde Rolândia", "24H": "24h", "STA": "Santa", "STO": "Santo",
           "UPA24H": "UPA 24h", "24HORAS": "24 horas", "12H": "12h", "DOESTE": "d'Oeste", "CEL": "Cel."}


def sem_acento(s):
    import unicodedata
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")


DIC = {sem_acento(w).upper(): w for w in ACENTOS}
DIC["CIRURGIA"] = "Cirurgia"

# Nomes pelos quais os serviços são conhecidos quando o CNES traz só a razão social ou uma sigla.
# O nome oficial continua no campo "oficial" e também é usado na busca.
APELIDOS = {
    ("Sarandi", "METROPOLITANA DE SARANDI"): "Hospital Metropolitano de Sarandi",
    ("Sarandi", "UPA 24 HS GUSTAVO FARIAS"): "UPA Sarandi 24h (Gustavo Farias)",
    ("Mandaguari", "SOCIEDADE BENEFICENTE CRISTO REI"): "Hospital Cristo Rei",
    ("Londrina", "ISCAL"): "Santa Casa de Londrina (ISCAL)",
    ("Londrina", "HOSPITAL DOUTOR EULALINO IGNACIO DE ANDRADE HZS"): "Hospital Zona Sul (Dr. Eulalino Andrade)",
    ("Londrina", "HOSPITAL DOUTOR ANISIO FIGUEIREDO HZN"): "Hospital Zona Norte (Dr. Anísio Figueiredo)",
    ("Londrina", "HOSPITAL UNIVERSITARIO REGIONAL DO NORTE DO PARANA"): "Hospital Universitário de Londrina (HU UEL)",
    ("Maringá", "HOSPITAL UNIVERSITARIO REGIONAL DE MARINGA"): "Hospital Universitário de Maringá (HUM)",
    ("Maringá", "SANTA CASA DE MARINGA HOSPITAL E MAT M AUXILIADORA"): "Santa Casa de Maringá",
    ("Maringá", "FILIAL HMM"): "Hospital e Maternidade Maringá (filial)",
    ("Maringá", "UNIDADE DE PRONTO ATENDIMENTO UPA ZONA SUL"): "UPA Zona Sul",
    ("Maringá", "UNIDADE DE PRONTO ATENDIMENTO UPA ZONA NORTE"): "UPA Zona Norte",
    ("Maringá", "PROVISAO HOSP DE OLHOS DE MGA E MATERBABY REPROD HUMANA"): "Provisão Hospital de Olhos / Materbaby",
    ("Maringá", "CIASU CENTRO INTEGRADO DE ASSISTENCIA A SAUDE UNIMED"): "CIASU Unimed",
    ("Maringá", "INSTITUTO DO VER VITREO E RETINA"): "Instituto do Ver – Vítreo e Retina",
    ("Apucarana", "HNSG HOSPITAL DA PROVIDENCIA"): "Hospital da Providência",
    ("Apucarana", "HNSG HOSPITAL PROVIDENCIA MATERNO INFANTIL"): "Hospital da Providência Materno Infantil",
    ("Apucarana", "UPA UNIDADE DE PRONTO ATENDIMENTO DE APUCARANA PR"): "UPA Apucarana",
    ("Arapongas", "HONPAR HOSPITAL NORTE PARANAENSE"): "HONPAR – Hospital Norte Paranaense",
    ("Arapongas", "IRMANDADE SANTA CASA DE ARAPONGAS"): "Santa Casa de Arapongas",
    ("Arapongas", "UPA UNIDADE DE PRONTO ATENDIMENTO"): "UPA Arapongas",
    ("Campo Mourão", "HOSPITAL SANTA CASA DE MISERICORDIA"): "Santa Casa de Campo Mourão",
    ("Campo Mourão", "UNIDADE DE PRONTO ATENDIMENTO UPA DE CAMPO MOURAO"): "UPA Campo Mourão",
    ("Paranavaí", "UNIDADE PRONTO ATENDIMENTO UPA 24"): "UPA Paranavaí 24h",
    ("Peabiru", "UNIDADE DE PRONTO ATENDIMENTO"): "UPA Peabiru",
    ("Ivaiporã", "UNIDADE DE PRONTO ATENDIMENTO UPA DE IVAIPORA"): "UPA Ivaiporã",
    ("Telêmaco Borba", "UNIDADE DE PRONTO ATENDIMENTO"): "UPA Telêmaco Borba",
    ("Umuarama", "INSTITUTO NOSSA SENHORA APARECIDA"): "Hospital Nossa Senhora Aparecida",
    ("Nova Esperança", "HOSP MUN E REG SAGRADO CORACAO DE JESUS NOVA ESPERANCA"): "Hospital Municipal Sagrado Coração de Jesus",
    ("Perobal", "P M DE PEROBAL"): "Pronto Atendimento de Perobal",
    ("Presidente Prudente", "SANTA CASA HOSP DR ARISTOTELES OLIVEIRA MARTINS PRES PRUDENT"): "Santa Casa de Presidente Prudente",
    ("Presidente Prudente", "HOSPITAL PSIQUIATRICO ESPIRITA BEZERRA DE MENEZES P PRUDENT"): "Hospital Psiquiátrico Bezerra de Menezes",
    ("Presidente Prudente", "HOSPITAL DOMINGOS LEONARDO CERAVOLO PRESIDENTE PRUDENTE"): "Hospital Regional (Domingos Leonardo Cerávolo)",
}


def bonito(s):
    s = re.sub(r"\bN S(RA)?\b", "N SRA", re.sub(r"[.,]+", " ", s.upper()))
    out = []
    for i, w in enumerate(s.split()):
        if w in EXPANDE: t = EXPANDE[w]
        elif w == "N" and i + 1 < len(s.split()) and s.split()[i + 1] == "SRA": t = "N."
        elif w in SIGLAS: t = w
        elif w in DIC: t = DIC[w]
        else: t = w.capitalize()
        if i and t.lower() in MINUSCULAS: t = t.lower()
        out.append(t)
    return " ".join(out)


def km(a, b, c, d):
    p = math.radians
    h = math.sin(p(a - c) / 2) ** 2 + math.cos(p(a)) * math.cos(p(c)) * math.sin(p(b - d) / 2) ** 2
    return 2 * 6371 * math.asin(math.sqrt(h))


def coordenada(r):
    try: a, b = float(r["NU_LATITUDE"]), float(r["NU_LONGITUDE"])
    except ValueError: return None
    return (a, b) if a and b else None


def posicao(r, centro, vizinhos):
    """A coordenada da unidade, se bater com a vizinhança; senão a da vizinhança; senão o centro da cidade."""
    c = coordenada(r)
    if c and km(*c, *centro) > 15: c = None
    for chave, raio in ((("cep", r["CO_CEP"]), 1), (("bairro", r["CO_IBGE"], sem_acento(r["NO_BAIRRO"]).upper().strip()), 2.5)):
        v = [x for x in vizinhos.get(chave, []) if km(*x, *centro) <= 15]
        if len(v) >= 4:
            m = statistics.median(x[0] for x in v), statistics.median(x[1] for x in v)
            return c if c and km(*c, *m) <= raio else m
    return c or centro


def telefone(t):
    d = re.sub(r"\D", "", t or "").lstrip("0")
    if len(d) in (10, 11): return f"({d[:2]}) {d[2:-4]}-{d[-4:]}"
    return ""


def endereco(r):
    num = r["NU_ENDERECO"].strip().upper()
    tem_num = bool(re.match(r"^\d+$", num)) and int(num) > 0
    return ", ".join(x for x in (bonito(r["NO_LOGRADOURO"]), num.lstrip("0") if tem_num else "s/n") if x)


def main(cnes, municipios):
    mun = {}
    for r in csv.DictReader(open(municipios, encoding="utf-8-sig")):
        a, b = float(r["latitude"]), float(r["longitude"])
        d = km(a, b, *ORIGEM)
        if d <= RAIO_KM and r["codigo_uf"] in UF:
            mun[r["codigo_ibge"][:6]] = (r["nome"], UF[r["codigo_uf"]], (a, b))
    for nome, _, _ in mun.values():         # acentos dos nomes das cidades
        for w in nome.split(): DIC.setdefault(sem_acento(w).upper(), w)
    ativos = [r for r in csv.DictReader(open(cnes, encoding="latin-1"), delimiter=";")
              if r["CO_IBGE"] in mun and not r["CO_MOTIVO_DESAB"]]

    vizinhos = collections.defaultdict(list)
    for r in ativos:
        c = coordenada(r)
        if c:
            if not r["CO_CEP"].endswith("000"): vizinhos[("cep", r["CO_CEP"])].append(c)
            vizinhos[("bairro", r["CO_IBGE"], sem_acento(r["NO_BAIRRO"]).upper().strip())].append(c)

    escolhidos, samu, postos = [], collections.defaultdict(list), collections.defaultdict(list)
    for r in ativos:
        t, h24, nome = r["TP_UNIDADE"], r["CO_TURNO_ATENDIMENTO"].lstrip("0") == "6", r["NO_FANTASIA"]
        if t in HOSPITALARES: escolhidos.append((r, HOSPITALARES[t]))
        elif t == "42" and "SAMU" in nome: samu[r["CO_IBGE"]].append(r)
        elif t in ("2", "4", "36") and h24 and not SEM_PLANTAO.search(nome):
            if t != "36" or CLINICAS_COM_PA.search(nome): escolhidos.append((r, "ubs"))
        elif t == "2" and r["CO_NATUREZA_JUR"].startswith("1") and not SEM_PLANTAO.search(nome): postos[r["CO_IBGE"]].append(r)
    for rs in samu.values():
        escolhidos.append((next((r for r in rs if "AVANCAD" in r["NO_FANTASIA"]), rs[0]), "samu"))
    # Municípios sem hospital, PA ou posto 24h: entram os principais centros de saúde.
    cobertos = {r["CO_IBGE"] for r, tipo in escolhidos if tipo != "samu"}
    for m in mun:
        if m not in cobertos:
            ordem = sorted(postos[m], key=lambda r: (r["CO_TURNO_ATENDIMENTO"].lstrip("0") not in "45", "CENTRO" not in r["NO_FANTASIA"]))
            escolhidos += [(r, "ubs") for r in ordem[:3]]

    vistos, locais = {}, []
    escolhidos.sort(key=lambda x: (x[0]["CO_TURNO_ATENDIMENTO"].lstrip("0") != "6", x[1] == "dia"))
    for r, tipo in escolhidos:
        cidade, uf, centro = mun[r["CO_IBGE"]]
        lat, lon = posicao(r, centro, vizinhos)
        nome = APELIDOS.get((cidade, r["NO_FANTASIA"])) or bonito(r["NO_FANTASIA"])
        if tipo == "samu": nome = f"SAMU 192 – base {cidade}"
        if tipo == "ubs" and re.match(r"(Dr|Dra|Pref)\. ", nome): nome = "UBS " + nome
        chave = (cidade, re.sub(rf"\s+de\s+{re.escape(cidade)}$", "", nome))
        if chave in vistos: continue        # mesmo serviço com dois cadastros
        vistos[chave] = 1
        nj = r["CO_NATUREZA_JUR"][:1]
        locais.append({
            "id": "cnes-" + r["CO_CNES"].zfill(7), "nome": nome, "oficial": r["NO_FANTASIA"], "cidade": cidade, "uf": uf, "tipo": tipo,
            "rede": {"1": "público", "3": "filantrópico"}.get(nj, "privado"),
            "h24": r["CO_TURNO_ATENDIMENTO"].lstrip("0") == "6",
            "end": endereco(r), "bairro": bonito(r["NO_BAIRRO"]), "tel": telefone(r["NU_TELEFONE"]),
            "lat": round(lat, 4), "lon": round(lon, 4),
        })
    locais.sort(key=lambda l: (round(km(l["lat"], l["lon"], *ORIGEM)), sem_acento(l["cidade"]), sem_acento(l["nome"])))
    saida = os.path.join(os.path.dirname(__file__), "..", "dados", "locais.json")
    with open(saida, "w", encoding="utf-8") as f:
        f.write('{"fonte":"CNES/DATASUS","gerado":"%s","locais":[\n' % datetime.date.today())
        f.write(",\n".join(json.dumps(l, ensure_ascii=False, separators=(",", ":")) for l in locais))
        f.write("\n]}\n")
    print("Sem unidade:", {v[0] for v in mun.values()} - {l["cidade"] for l in locais})
    print(len(locais), "locais em", len({l["cidade"] for l in locais}), "de", len(mun), "municípios", dict(collections.Counter(l["tipo"] for l in locais)))


if __name__ == "__main__":
    main(*sys.argv[1:3])
