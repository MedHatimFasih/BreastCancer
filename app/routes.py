import locale

import pandas as pd
from flask import Blueprint, Response, jsonify, render_template, request

from app.mesures import FORMES, MESURES_DE_BASE
from app.prediction import (
    DonneesInvalides, curseurs, exemples, fiabilite, lire_csv, predire, reference, scores_test,
)

pages = Blueprint("pages", __name__)


def decimale_du_pc():
    """« , » ou « . » selon la région de l'ordinateur : Excel lit les CSV avec ce réglage."""
    # shortcut: région du serveur, à demander au navigateur si l'application est mise en ligne
    locale.setlocale(locale.LC_NUMERIC, "")
    try:
        return locale.localeconv()["decimal_point"]
    finally:
        locale.setlocale(locale.LC_NUMERIC, "C")


DECIMALE = decimale_du_pc()


@pages.get("/")
def analyse():
    return render_template("analyse.html", decimale=DECIMALE, mesures=MESURES_DE_BASE, formes=FORMES)


@pages.get("/demonstration")
def demonstration():
    return render_template("demonstration.html", curseurs=curseurs(), mesures=MESURES_DE_BASE, formes=FORMES)


@pages.get("/a-propos")
def a_propos():
    scores = scores_test()
    return render_template("a_propos.html", scores=scores, fiabilite=fiabilite(scores), mesures=MESURES_DE_BASE)


@pages.get("/exemple.csv")
def fichier_exemple():
    lignes = [{"cas": f"demo-{e['id']}", **e["mesures"]} for e in exemples()]
    # Le BOM indique l'UTF-8 à Excel
    return Response(
        "\ufeff" + pd.DataFrame(lignes).to_csv(index=False, sep=";" if DECIMALE == "," else ",", decimal=DECIMALE),
        mimetype="text/csv",
        headers={"Content-Disposition": "attachment; filename=exemple.csv"},
    )


@pages.get("/api/reference")
def api_reference():
    return jsonify(reference())


@pages.get("/api/exemples")
def api_exemples():
    return jsonify(exemples())


@pages.post("/api/predire")
def api_predire():
    mesures = request.get_json(silent=True)
    if not isinstance(mesures, dict):
        raise DonneesInvalides("Envoyez les 30 mesures au format JSON.")
    return jsonify(predire(pd.DataFrame([mesures]))[0])


@pages.post("/api/predire-csv")
def api_predire_csv():
    fichier = request.files.get("fichier")
    if fichier is None:
        raise DonneesInvalides("Aucun fichier reçu.")
    return jsonify(predire(lire_csv(fichier.read())))


@pages.errorhandler(DonneesInvalides)
def donnees_invalides(erreur):
    return jsonify(erreur=str(erreur)), 400


@pages.app_errorhandler(413)
def fichier_trop_grand(_):
    return jsonify(erreur="Fichier trop grand : 1 Mo maximum."), 413
