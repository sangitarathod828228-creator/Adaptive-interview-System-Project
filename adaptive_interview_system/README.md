# PrepPilot AI V2
### AI-Powered Adaptive Technical Interview & Viva Preparation System

**PrepPilot AI** is an adaptive technical interview and viva preparation platform designed to help students and internship applicants prepare for technical assessments. It combines AI-powered assistance, study material processing and structured assessment stages to support more effective preparation.

🌐 **Live Demo:** https://adaptive-interview-system-project.onrender.com

---

## 🎯 Project Objective

The main objective of PrepPilot AI is to provide students with an interactive platform where they can prepare for technical interviews and viva examinations through structured assessments, AI assistance and performance tracking.

The system aims to make preparation more organized, interactive and personalized.

## ✨ Key Features

- **Notes Processing:** Upload study material and work with notes for preparation.
- **AI-Powered Question Generation:** Generate practice questions using integrated AI services.
- **Adaptive Assessment:** A structured assessment divided into five stages.
- **MCQ Assessment:** Practice multiple-choice questions.
- **Written Assessment:** Test conceptual understanding through written answers.
- **Technical Reasoning:** Practice technical and logical reasoning questions.
- **Speaking Mock Interview:** Practice interview responses using supported browser speech features.
- **Trap Questions:** Practice challenging questions designed to test conceptual understanding.
- **Progress Dashboard:** View assessment performance and identify strengths and areas for improvement.
- **Language Preference:** English and Hinglish options.

## 📝 Assessment Structure

The assessment is designed around a total of 100 marks.

| Assessment Stage | Marks |
|---|---:|
| MCQ Assessment | 20 |
| Written Assessment | 25 |
| Technical Reasoning | 25 |
| Speaking Mock Interview | 20 |
| Trap Questions | 10 |
| **Total** | **100** |

## 🛠️ Technology Stack

| Component | Technologies |
|---|---|
| Frontend | HTML, CSS, JavaScript |
| Backend | Node.js, Express.js |
| Database | MongoDB |
| AI Integration | Groq, Google Gemini |
| Web Research Integration | Olostep |
| Additional Tools | PDF.js, Browser Speech APIs |
| Deployment | Render |
| Version Control | Git and GitHub |

## 🏗️ System Architecture

PrepPilot AI follows a client-server architecture.

1. **Frontend:** Provides the user interface and assessment experience.
2. **Backend:** Handles application requests and communicates with external services.
3. **AI Services:** Groq and Google Gemini support AI-related operations.
4. **Web Research:** Olostep provides web research capabilities through its integration.
5. **Database:** MongoDB supports data storage.
6. **Deployment:** The application is hosted on Render.

## 🚀 Run Locally

### Prerequisites

- Node.js and npm
- Git
- Visual Studio Code (recommended)
- MongoDB connection
- Required API credentials

### Installation

1. Clone the repository:

   ```bash
   git clone https://github.com/sangitarathod828228-creator/Adaptive-interview-System-Project.git
   ```

2. Open the project folder:

   ```bash
   cd Adaptive-interview-System-Project
   ```

3. Install dependencies:

   ```bash
   npm install
   ```

4. Create a `.env` file inside the `adaptive_interview_system` folder.

5. Add the required environment variables:

   ```env
   PORT=3000
   MONGODB_URI=your_mongodb_connection_string
   JWT_SECRET=your_jwt_secret
   GROQ_API_KEY=your_groq_api_key
   GEMINI_API_KEY=your_gemini_api_key
   OLOSTEP_API_KEY=your_olostep_api_key
   ```

   Replace the placeholder values with your own credentials.

6. Start the application from the repository root:

   ```bash
   npm start
   ```

7. Open the application in your browser:

   ```text
   http://localhost:3000
   ```

## 🔐 Environment Variables & Security

- Never upload your `.env` file to GitHub.
- Keep API keys and database credentials private.
- Use environment variables for sensitive configuration.
- The repository includes a `.gitignore` to exclude sensitive files and dependencies.

## 🌍 Live Deployment

PrepPilot AI V2 is deployed using Render.

**Live Application:**  
https://adaptive-interview-system-project.onrender.com

Note: The free hosting service may take some time to respond when it starts after a period of inactivity.

## 🔮 Future Enhancements

- Improved adaptive question difficulty.
- More detailed topic-wise performance analysis.
- Enhanced AI feedback and evaluation.
- Improved PDF processing, including scanned-document support.
- Additional accessibility and privacy improvements.
- Downloadable assessment reports.

## 👩‍💻 Project Information

**Project Name:** PrepPilot AI V2  
**Project Type:** Academic Major Project  
**Domain:** Artificial Intelligence | Web Development | Technical Interview Preparation

---

*PrepPilot AI — Prepare Smarter. Practice Better. Build Confidence.*
