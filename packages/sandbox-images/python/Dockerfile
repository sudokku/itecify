FROM python:3.12-slim

WORKDIR /app

# Install dev tooling (per D-07: unpinned; per D-08: --no-cache-dir)
RUN pip install --no-cache-dir ipython black ruff numpy requests

RUN useradd -m -u 1000 appuser && chown -R appuser:appuser /app

USER appuser

CMD ["bash"]
