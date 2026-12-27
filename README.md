# Lecture de ponctions

Application web d'aide à la lecture des ponctions du sein. À partir de 30 mesures de noyaux cellulaires, un modèle de machine learning donne un score à chaque cas et signale ceux où il hésite. La décision revient au médecin.

## Fonctionnalités

- **Import** d'un fichier CSV, y compris exporté d'Excel, ou **saisie** d'un cas à la main
- **Tri des cas** par score : élevé, à revoir, bas, avec une recherche par numéro
- **Contrôle des mesures** : un cas mal saisi est signalé au lieu de recevoir un score
- **Explication** de chaque score : les mesures les plus influentes et la place de chaque mesure par rapport aux tumeurs bénignes connues
- **Conclusion du médecin** et compte rendu à imprimer ou à enregistrer en PDF
- **Export** des scores et des conclusions en CSV
- **Démonstration** avec des tumeurs au diagnostic connu et une simulation
- **Modes clair et sombre**, sur ordinateur et téléphone

Les cas et les conclusions restent dans l'onglet du navigateur jusqu'à sa fermeture. Le bouton **Effacer** les supprime tout de suite.

## Installation

Avec Python 3.13, dans PowerShell :

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python -m flask --app app run
```

Puis ouvrir http://127.0.0.1:5000.

## Utilisation

1. Télécharger le fichier exemple depuis la page **Analyse** pour voir le format attendu.
2. Importer un fichier CSV (une ligne par cas) ou saisir un cas, sans nom de patient.
3. Ouvrir un cas, lire son score et son explication.
4. Écrire une conclusion, puis imprimer le compte rendu ou exporter les résultats.

## Technologies

Python, Flask, scikit-learn, HTML, CSS et JavaScript.

Données : [Breast Cancer Wisconsin (Diagnostic)](https://archive.ics.uci.edu/dataset/17/breast+cancer+wisconsin+diagnostic).

## Développeurs

Aichae, Aya, Idriss et Hatim
