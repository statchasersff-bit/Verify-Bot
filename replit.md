# StatChasers Verify Bot Dashboard

## Overview

This is a Discord bot application for the StatChasers fantasy football community that automates user verification through Sleeper account integration. The system verifies members by connecting their Discord accounts to their Sleeper fantasy football accounts, counts their league participation, and automatically assigns appropriate Discord roles based on their activity level and league formats.

**Current Status (January 2025):** The Discord bot is live and operational, running as "StatChasers Verify Bot#7535" with full verification and role management capabilities. The system now uses a TypeScript full-stack setup with React frontend and Express backend. Fixed path-to-regexp routing error by temporarily removing Vite integration - Discord bot connects successfully and API endpoints are functional.

**Recent Updates:** Verification system fixed and now working correctly by checking league users' display_name and metadata.team_name fields. Added league filtering to only count leagues with specific tags: [DYNASTY BB], [DYNASTY], [REDRAFT], or [REDRAFT BB] in the league name. This ensures role assignment is based only on officially tagged StatChasers leagues.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React with TypeScript using Vite as the build tool
- **UI Framework**: Tailwind CSS with shadcn/ui component library for consistent Discord-themed styling
- **State Management**: TanStack Query (React Query) for server state management and API caching
- **Routing**: Wouter for lightweight client-side routing
- **Styling**: Custom Discord-themed color palette with dark mode support

### Backend Architecture
- **Runtime**: Node.js with Express.js REST API
- **Language**: TypeScript with ES modules
- **Database ORM**: Drizzle ORM with PostgreSQL support
- **Storage Strategy**: Configurable storage interface with in-memory implementation for development
- **API Design**: RESTful endpoints for dashboard data, command execution, and bot status

### Discord Bot Integration
- **Library**: Discord.js v14 for Discord API interaction
- **Commands**: Slash commands for setup, verification management, and user lookup
- **Verification Flow**: Multi-step process involving temporary team name verification on Sleeper
- **Role Management**: Automated tier and format role assignment based on league participation

### Data Storage Schema
- **User Management**: Basic user authentication with username/password
- **Verification Records**: Discord user ID to Sleeper account mapping with verification status
- **Audit Logging**: Complete activity tracking for all verification and administrative actions
- **Cache Management**: Sleeper league data caching with automatic refresh cycles

### Role Assignment Logic
- **Tier Roles**: Based on league count (1-5: Intern Scout, 6-25: Position Coach, 26-50: Coordinator, 51-99: General Manager, 100+: Commissioner of Chaos)
- **Format Roles**: Based on league types (Redraft, Dynasty, Baseball variants)
- **Automatic Updates**: Roles refresh automatically when league participation changes

### Cache Management System
- **Data Source**: Sleeper API integration for league and user data
- **Refresh Cycle**: Automatic cache updates every 6 hours
- **Manual Refresh**: Dashboard and command-based cache refresh capabilities
- **Performance**: In-memory caching with configurable commissioner tracking

## External Dependencies

### Core Services
- **Discord API**: Bot functionality, user management, and role assignment
- **Sleeper API**: Fantasy league data, user verification, and participation tracking
- **Neon Database**: PostgreSQL hosting for production data storage

### Development Tools
- **Replit Integration**: Development environment with cartographer plugin for debugging
- **ESBuild**: Production bundling for server-side code
- **Drizzle Kit**: Database migrations and schema management

### UI Libraries
- **Radix UI**: Accessible component primitives for complex UI interactions
- **Lucide React**: Consistent iconography throughout the application
- **React Hook Form**: Form validation and management with Zod schemas

### Authentication & Security
- **Express Sessions**: Session management with PostgreSQL session store
- **Environment Variables**: Secure configuration for API keys and database credentials
- **CORS Protection**: Cross-origin request security for API endpoints