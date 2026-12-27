import pandas as pd
from flask import Blueprint, Response, jsonify, render_template, request

from app.mesures import MESURES_DE_BASE
from app.prediction import DonneesInvalides, curseurs, exemples, fiabilite, predire, reference

pages = Blueprint("pages", __name__)


@pages.get("/")
def analyse():
    return render_template("analyse.html")


@pages.get("/demonstration")
def demonstration():
    return render_template("demonstration.html", curseurs=curseurs())


@pages.get("/a-propos")
def a_propos():
    return render_template("a_propos.html", fiabilite=fiabilite(), mesures=MESURES_DE_BASE)


@pages.get("/exemple.csv")
def fichier_exemple():
    lignes = [{"cas": f"demo-{e['id']}", **e["mesures"]} for e in exemples()]
    return Response(
        pd.DataFrame(lignes).to_csv(index=False),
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
    try:
        tableau = pd.read_csv(fichier, index_col=False, dtype={"cas": str, "id": str})
    except ValueError:
        raise DonneesInvalides("Fichier illisible : envoyez un CSV avec des virgules comme séparateur.")
    return jsonify(predire(tableau))


@pages.errorhandler(DonneesInvalides)
def donnees_invalides(erreur):
    return jsonify(erreur=str(erreur)), 400


@pages.app_errorhandler(413)
def fichier_trop_grand(_):
    return jsonify(erreur="Fichier trop grand : 1 Mo maximum."), 413
