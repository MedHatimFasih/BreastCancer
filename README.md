# Noyau

Application web d'aide à la lecture des ponctions du sein. À partir de 30 mesures de noyaux cellulaires, un modèle de machine learning donne un score à chaque cas et signale ceux où il hésite. La décision revient au médecin.

## Fonctionnalités

- **Import** d'un fichier CSV contenant un ou plusieurs cas
- **Tri des cas** en trois groupes : score élevé, à revoir, score bas
- **Explication** de chaque score : les mesures les plus influentes et la position du cas parmi les tumeurs connues
- **Conclusion du médecin** et compte rendu à imprimer ou à enregistrer en PDF
- **Démonstration** avec des tumeurs au diagnostic connu et une simulation

Les fichiers importés et les conclusions ne sont pas enregistrés.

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
2. Importer un fichier CSV : une ligne par cas, sans nom de patient.
3. Ouvrir un cas, lire son score et son explication.
4. Écrire une conclusion et imprimer le compte rendu.

## Technologies

Python, Flask, scikit-learn, HTML, CSS et JavaScript.

Données : [Breast Cancer Wisconsin (Diagnostic)](https://archive.ics.uci.edu/dataset/17/breast+cancer+wisconsin+diagnostic).

## Développeurs

Aichae, Aya, Idriss et Hatim
