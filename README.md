# Roamio – AI Travel Planner

Roamio is an AI-powered travel planner that helps users plan trips by providing flight information, hotel suggestions, and personalized day-by-day itineraries based on their budget and preferences.

## Features

- Search for flight information.
- Find hotel suggestions.
- Generate personalized travel itineraries.
- Plan trips according to budget and preferences.
- Multi-agent workflow using LangGraph.

## Tech Stack

- Python
- LangGraph
- LangChain
- Groq LLM
- FastAPI
- Aviationstack API
- Tavily API
- PostgreSQL
- HTML, CSS, JavaScript
- Docker

## Project Structure

```text
Roamio/
├── app.py
├── backend.py
├── test.py
├── Dockerfile
├── .dockerignore
├── requirements.txt
├── templates/
│   └── index.html
├── static/
│   ├── style.css
│   └── script.js
└── tools/
    ├── tavily_tool.py
    └── flight_tool.py
```

## Installation

**1. Clone the repository**

```bash
git clone <your-repository-url>
cd Roamio
```

**2. Create a virtual environment**

```bash
python -m venv venv
venv\Scripts\activate
```

**3. Install dependencies**

```bash
pip install -r requirements.txt
```

**4. Create a `.env` file**

Add your API keys and database URL:

```env
GROQ_API_KEY=your_api_key
DATABASE_URL=your_database_url
```

Also add your Tavily and Aviationstack API keys using the variable names configured in your code.

**5. Run the application**

```bash
uvicorn app:app --reload
```

Open http://127.0.0.1:8000 in your browser.

## Docker

Build the image:

```bash
docker build -t roamio .
```

Run the container:

```bash
docker run -p 8080:8080 --env-file .env roamio
```

## Future Improvements

- Live hotel availability and booking.
- Interactive maps.
- Better budget estimation.
- Conversational trip modifications.

## Project Goal

To make travel planning easier by combining AI agents and external APIs into one application.