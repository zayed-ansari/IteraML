FROM python:3.12-slim

WORKDIR /workspace

RUN pip install --no-cache-dir \
    numpy \
    pandas \ 
    scikit-learn \
    matplotlib \
    xgboost \
    imbalanced-learn

CMD [ "python", "--version" ]