import pandas as pd
from flask import Blueprint, jsonify, render_template, request

from app.prediction import DonneesInvalides, exemples, predire

pages = Blueprint("pages", __name__)


@pages.get("/")
def accueil():
    return render_template("index.html")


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
        tableau = pd.read_csv(fichier, index_col=False)
    except ValueError:
        raise DonneesInvalides("Fichier illisible : envoyez un CSV avec des virgules comme séparateur.")
    return jsonify(predire(tableau))


@pages.errorhandler(DonneesInvalides)
def donnees_invalides(erreur):
    return jsonify(erreur=str(erreur)), 400


@pages.app_errorhandler(413)
def fichier_trop_grand(_):
    return jsonify(erreur="Fichier trop grand : 1 Mo maximum."), 413
