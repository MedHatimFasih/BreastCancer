import pandas as pd
from flask import Blueprint, jsonify, render_template, request

from app.mesures import MESURES_DE_BASE
from app.prediction import DonneesInvalides, comparaison, curseurs, exemples, predire

pages = Blueprint("pages", __name__)


@pages.get("/")
def accueil():
    tumeurs = exemples()
    numero = request.args.get("tumeur", type=int)
    choisie = next((t for t in tumeurs if t["id"] == numero), tumeurs[0])
    return render_template(
        "index.html",
        tumeurs=tumeurs,
        choisie=choisie,
        resultat=predire(pd.DataFrame([choisie["mesures"]]))[0],
        curseurs=curseurs(),
        modeles=comparaison(),
        mesures=MESURES_DE_BASE,
    )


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
