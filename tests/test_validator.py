import pytest 
import pandas as pd 
from main import Plan, validate


@pytest.fixture
def sample_df():
	return pd.DataFrame({
		'area': [1000, 1500, 2000, 2500],
		'bedrooms': [2,3,3,4],
		'price': [100000, 150000, 200000, 250000],
		})


@pytest.fixture
def sample_plan():
	return Plan(
		task_type = "regression",
		drop_columns = [],
		reasoning = "Predict house prices",
		target_column = "price",
		preprocessing = [],
		models_to_try = ["RandomForest"],
		metric  = "r2",
		dependencies = [],
		dependency_logs = '',
		requested_target = "price"
)


def test_valid_regression(sample_df, sample_plan):
	assert validate(sample_df, sample_plan) == []

def test_missing_target(sample_df, sample_plan):
	sample_plan.target_column = 'salary'
	problems = validate(sample_df, sample_plan)
	
	assert "target 'salary' is not a column" in problems

def test_non_metric_target(sample_df, sample_plan):
	sample_df['price'] = ['low', 'medium', 'high', 'high']
	problems = validate(sample_df, sample_plan)
	assert "regression target is not numeric" in problems

def test_missing_target_values(sample_df, sample_plan):
    sample_df["price"] = float("nan")

    problems = validate(sample_df, sample_plan)

    assert "target is entirely missing" in problems


def test_single_sample_class(sample_df, sample_plan):
    sample_plan.task_type = "classification"
    sample_df["price"] = [0, 0, 0, 1]

    problems = validate(sample_df, sample_plan)

    assert "some classes have only 1 sample" in problems














