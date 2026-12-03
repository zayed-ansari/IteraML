import pytest
import pandas as pd 
from main import Plan, outlier_check_node

@pytest.fixture
def outlier_state(tmp_path):
    df = pd.DataFrame({
        'area': [1000] * 11,
        'price': [100] * 10 + [10000]
    })

    dataset_path = tmp_path / 'data.csv'
    df.to_csv(dataset_path, index= False)

    return{
        "dataset_name": str(dataset_path),
        "output_dir": str(tmp_path/ 'output'),
        "outlier_checked": False,
        "plan": Plan(
            task_type="regression",
            drop_columns=[],
            reasoning= "Predict price",
            target_column= "price",
            preprocessing= [],
            models_to_try= ["RandomForest"],
            metric= "r2",
            dependencies=[],
            dependency_logs="",
            requested_target="price"
        )
    }

def test_classification_skipped(outlier_state):
    outlier_state["plan"].task_type = "classification"

    result = outlier_check_node(outlier_state)

    assert result["outlier_checked"] is True
    assert "dataset_name" not in result


def test_already_checked(outlier_state):
    outlier_state["outlier_checked"] = True

    result = outlier_check_node(outlier_state)

    assert result == {}


def test_remove_outliers(outlier_state, monkeypatch):
    monkeypatch.setattr("main.interrupt", lambda _: "1")

    result = outlier_check_node(outlier_state)

    cleaned_df = pd.read_csv(result["dataset_name"])

    assert len(cleaned_df) == 10
    assert cleaned_df["price"].max() == 100
    assert result["outlier_checked"] is True


def test_keep_outliers(outlier_state, monkeypatch):
    monkeypatch.setattr("main.interrupt", lambda _: "6")

    result = outlier_check_node(outlier_state)

    assert result["outlier_checked"] is True
    assert "dataset_name" not in result


def test_no_outliers(outlier_state):
    df = pd.DataFrame({
        "area": [1000] * 10,
        "price": [100] * 10
    })

    df.to_csv(outlier_state["dataset_name"], index=False)

    result = outlier_check_node(outlier_state)

    assert result["outlier_checked"] is True
    assert "dataset_name" not in result