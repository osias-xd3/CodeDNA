# Long Method data

The local copy is `data/raw/Python_LongMethodSmell_Dataset.csv` relative to the project root. Sandouka and Aljamaan published the file in version 1 of their 2023 deposit under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The local bytes match the original. Retain attribution and identify changes when sharing derivatives. [Official deposit](https://zenodo.org/records/7512516)

To restore the ignored raw file in a fresh checkout, run from the project root with network access:

```bash
mkdir -p data/raw
curl -fL 'https://zenodo.org/records/7512516/files/Python_LongMethodSmell_Dataset.csv?download=1' -o data/raw/Python_LongMethodSmell_Dataset.csv
python3 -m unittest discover -s ml/tests -v
```

The checks verify the recorded digest and observations about the CSV. Read [the audit](../../docs/DATASET_REPORT.md) before using any column. The target header has a trailing ASCII space.
