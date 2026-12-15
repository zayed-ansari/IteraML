from fastapi.testclient import TestClient
from backend.api import app
from backend.storage import save_experiment


def test_empty_history():
    with TestClient(app) as client:
        response = client.get('/experiments')
        assert response.status_code == 200
        assert response.json() == []


def test_history_is_newest_first_and_excludes_internal_data():
    with TestClient(app) as client:
        for experiment_id, created_at in [
            ('old', '2026-01-01T00:00:00+00:00'),
            ('new', '2026-01-02T00:00:00+00:00'),
        ]:
            save_experiment({
                'experiment_id': experiment_id,
                'status': 'completed',
                'created_at': created_at,
                'run_dir': '/internal/path',
                'result': {
                    'best_model_name': 'LogisticRegression',
                    'best_score': 0.94,
                    'task_type': 'classification',
                    'metric': 'accuracy',
                    'history': [{'scores': {'LogisticRegression': 0.94}}],
                },
            })
        response = client.get('/experiments')
        assert response.status_code == 200
        rows = response.json()
        assert [row['experiment_id'] for row in rows] == ['new', 'old']
        assert rows[0]['best_score'] == 0.94
        assert 'run_dir' not in rows[0]
        assert 'result' not in rows[0]
