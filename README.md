# Classification des tumeurs du sein (WDBC)

Projet de machine learning : prédire si une tumeur est **bénigne (0)** ou **maligne (1)** à partir de 30 mesures de noyaux cellulaires.

**Équipe :** Aichae, Aya, Idriss, Hatim

> Projet pédagogique : ne remplace pas un diagnostic médical.

## Structure

```text
├── EDAFF.ipynb            analyse exploratoire + Decision Tree, Random Forest, Naive Bayes
├── Modelisation.ipynb     régression logistique, KNN, XGBoost et choix du modèle
├── modele_final.joblib    modèle retenu : régression logistique
├── project/               dataset WDBC, données train/test, première version de l'EDA
├── requirements.txt       bibliothèques Python
└── app/                   application web
    ├── app.py             serveur Flask
    ├── test_app.py        tests
    ├── templates/         page HTML
    └── static/            design (CSS), puis JavaScript
```

Les fichiers `.xls` de `project/` sont en réalité des CSV : les lire avec `pd.read_csv`.
`Modelisation.ipynb` les cherche dans son propre dossier : les copier à côté de lui avant de le lancer.

## Architecture de l'application

```text
Navigateur (HTML, CSS, JavaScript)
      │  30 mesures (JSON ou CSV)
      ▼
Serveur Flask : vérifie les données
      ▼
modele_final.joblib : calcule la probabilité
      ▼
Navigateur : affiche le résultat
```

## Avancement

- [x] Analyse exploratoire
- [x] Modélisation
- [x] Squelette de l'application
- [ ] Calcul des scores et statistiques (`prepare.py`)
- [ ] Routes de prédiction
- [ ] Design final
- [ ] Interactions et graphiques

## Lancer l'application

Avec Python 3.13, dans PowerShell :

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python app/app.py
```

Puis ouvrir http://127.0.0.1:5000

Tests :

```powershell
.venv\Scripts\python app/test_app.py
```
