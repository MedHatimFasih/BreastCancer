from flask import Blueprint, render_template

pages = Blueprint("pages", __name__)


@pages.get("/")
def accueil():
    return render_template("index.html")
