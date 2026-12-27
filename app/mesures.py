"""Noms et explications des mesures, en français."""

MESURES_DE_BASE = {
    "radius": ("Rayon", "Distance moyenne entre le centre du noyau et son contour."),
    "texture": ("Texture", "Variation des niveaux de gris dans l'image du noyau."),
    "perimeter": ("Périmètre", "Longueur du contour du noyau."),
    "area": ("Aire", "Surface du noyau."),
    "smoothness": ("Lissage", "Variation locale du rayon : plus elle est faible, plus le contour est lisse."),
    "compactness": ("Compacité", "Écart entre la forme du noyau et un cercle."),
    "concavity": ("Concavité", "Profondeur des creux du contour."),
    "concave_points": ("Points concaves", "Nombre de creux dans le contour."),
    "symmetry": ("Symétrie", "Différence entre les deux moitiés du noyau."),
    "fractal_dimension": ("Dimension fractale", "Complexité du contour : plus elle est grande, plus il est irrégulier."),
}

FORMES = {"mean": "moyenne", "se": "erreur standard", "worst": "valeurs extrêmes"}


def nom_lisible(mesure):
    """worst_concave_points -> Points concaves (valeurs extrêmes)"""
    forme, base = mesure.split("_", 1)
    return f"{MESURES_DE_BASE[base][0]} ({FORMES[forme]})"
