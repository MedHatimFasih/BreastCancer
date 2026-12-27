# Classification des tumeurs du sein (WDBC)

Projet de machine learning : prédire si une tumeur est **bénigne (0)** ou **maligne (1)** à partir de 30 mesures de noyaux cellulaires.

**Équipe :** Aichae, Aya, Idriss, Hatim

> Projet pédagogique : ne remplace pas un diagnostic médical.

## Structure

```text
├── data/
│   ├── raw/                    dataset WDBC d'origine, à ne jamais modifier
│   └── processed/              données train/test (01_eda) et résultats comparés (03_comparaison)
├── notebooks/
│   ├── 01_eda.ipynb            analyse, préparation, Decision Tree, Random Forest, Naive Bayes
│   ├── 02_modelisation.ipynb   régression logistique, KNN, XGBoost et choix du modèle
│   ├── 03_comparaison.ipynb    comparaison finale des 6 modèles, sans réentraînement
│   └── archive/                première version de l'EDA
├── models/
│   ├── modele_final.joblib     modèle retenu : régression logistique
│   └── *.joblib                les 5 autres modèles, pour la comparaison
├── app/                        application web Flask
│   ├── __init__.py             création de l'application
│   ├── routes.py               adresses (URL)
│   ├── prediction.py           vérification des mesures et appel du modèle
│   ├── mesures.py              noms des mesures en français
│   ├── templates/              pages HTML
│   └── static/                 CSS et JavaScript
├── tests/                      tests des données, des modèles et de l'application
├── .github/workflows/          tests lancés par GitHub à chaque push et pull request
└── requirements.txt            bibliothèques Python
```

## Flux du projet

```text
data/raw ──> 01_eda ──> data/processed ──> 02_modelisation ──> models ──> 03_comparaison ──> app
```

Dans l'application :

```text
Navigateur ──30 mesures──> routes.py ──> prediction.py ──> modèle ──probabilité──> Navigateur
```

## Installation

Avec Python 3.13, dans PowerShell, depuis la racine du projet :

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
```

| Action | Commande |
|---|---|
| Lancer l'application | `.venv\Scripts\python -m flask --app app run` puis ouvrir http://127.0.0.1:5000 |
| Lancer les tests | `.venv\Scripts\python -m unittest discover tests` |
| Ouvrir les notebooks | `.venv\Scripts\python -m notebook notebooks` |

Relancer `02_modelisation.ipynb` remplace `models/modele_final.joblib` : lancer ensuite les tests.

## Avancement

- [x] Analyse exploratoire
- [x] Modélisation
- [x] Comparaison des 6 modèles
- [x] Architecture du projet
- [x] Prédiction (`app/prediction.py`)
- [x] Design
- [x] Interactions
- [ ] Graphiques

## Travailler en équipe

1. `git pull` avant de commencer.
2. Une branche par tâche : `git switch -c ma-tache`.
3. Lancer les tests, puis `git push -u origin ma-tache` et ouvrir une pull request.
