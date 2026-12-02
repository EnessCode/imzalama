import hashlib
import json
import os
from pathlib import Path

import psycopg2
from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv()

API_KEY = os.getenv("LLM_API_KEY") or os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
DATABASE_URL = os.getenv("DATABASE_URL")

client: genai.Client | None = genai.Client(api_key=API_KEY) if API_KEY else None


def _get_client() -> genai.Client:
    global client
    if client is None:
        api_key = (
            os.getenv("LLM_API_KEY")
            or os.getenv("GEMINI_API_KEY")
            or os.getenv("GOOGLE_API_KEY")
        )
        client = genai.Client(api_key=api_key)
    return client


def get_db_connection():
    if DATABASE_URL:
        return psycopg2.connect(DATABASE_URL)
    return psycopg2.connect(
        host=os.getenv("POSTGRES_HOST", "localhost"),
        port=os.getenv("POSTGRES_PORT", "5432"),
        dbname=os.getenv("POSTGRES_DB", "imzalama"),
        user=os.getenv("POSTGRES_USER", "postgres"),
        password=os.getenv("POSTGRES_PASSWORD", "postgres"),
    )


def get_embedding(text: str) -> list[float]:
    response = _get_client().models.embed_content(
        model="gemini-embedding-001",
        contents=text,
        config=types.EmbedContentConfig(output_dimensionality=768),
    )
    return response.embeddings[0].values


def seed_articles(json_path: str = "data/legal_articles.json") -> None:
    articles = json.loads(Path(json_path).read_text(encoding="utf-8-sig"))
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            for item in articles:
                full_text = f"{item['law_code']} Madde {item['article_no']} - {item['title']}: {item['content']}"
                content_hash = hashlib.sha256(full_text.encode("utf-8")).hexdigest()
                vector_str = str(get_embedding(full_text))

                cur.execute(
                    """
                    INSERT INTO legal_articles (law_code, article_no, title, content, content_hash, embedding, updated_at)
                    VALUES (%s, %s, %s, %s, %s, %s::vector, NOW())
                    ON CONFLICT (law_code, article_no)
                    DO UPDATE SET
                        title = EXCLUDED.title,
                        content = EXCLUDED.content,
                        content_hash = EXCLUDED.content_hash,
                        embedding = EXCLUDED.embedding,
                        updated_at = NOW();
                    """,
                    (
                        item["law_code"],
                        item["article_no"],
                        item["title"],
                        item["content"],
                        content_hash,
                        vector_str,
                    ),
                )
        conn.commit()
        print(f"{len(articles)} kanun maddesi veritabanına vektörleştirilerek kaydedildi.")
    finally:
        conn.close()


def search_articles(query: str, top_k: int = 3) -> list[dict]:
    vector_str = str(get_embedding(query))
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT law_code, article_no, title, content,
                       1 - (embedding <=> %s::vector) AS similarity
                FROM legal_articles
                ORDER BY embedding <=> %s::vector
                LIMIT %s;
                """,
                (vector_str, vector_str, top_k),
            )
            rows = cur.fetchall()
            return [
                {
                    "law_code": r[0],
                    "article_no": r[1],
                    "title": r[2],
                    "content": r[3],
                    "similarity": round(float(r[4]), 4),
                }
                for r in rows
            ]
    finally:
        conn.close()


if __name__ == "__main__":
    seed_articles()
    print("\n--- Test Araması: 'Ev sahibi 6 aylık depozito istiyor' ---")
    results = search_articles("Ev sahibi 6 aylık depozito istiyor", top_k=2)
    for res in results:
        print(f"[{res['law_code']} Md. {res['article_no']}] (Benzerlik: {res['similarity']}) -> {res['title']}")