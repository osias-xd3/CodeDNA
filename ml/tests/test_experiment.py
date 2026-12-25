import unittest

from ml.experiment_data import load_data, partitions, scores


class ExperimentTests(unittest.TestCase):
    def test_fold_and_holdout_isolation(self):
        rows, _ = load_data()
        folds, test = partitions(rows)
        assigned = test + [i for fold in folds for i in fold]
        self.assertCountEqual(assigned, list(rows))
        self.assertEqual(len(test), 163)
        self.assertEqual((folds, test), partitions(rows))
        for ids in folds + [test]:
            self.assertEqual({rows[i][1] for i in ids}, {0, 1})

    def test_positive_label_and_matrix_orientation(self):
        result = scores([0, 0, 0, 1], [0, 1, 1, 1])
        self.assertEqual(result["confusion_matrix"], [[1, 2], [0, 1]])
        self.assertAlmostEqual(result["mcc"], 1 / 3)
        self.assertEqual(result["f1"], .5)
