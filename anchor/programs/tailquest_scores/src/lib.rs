use anchor_lang::prelude::*;

declare_id!("9nrVKktWRYpJyPxJhRBg86CxthJ7Xim3RXzLxeEnJh3V");

const MAX_NICKNAME_LEN: usize = 24;
const MAX_SCORE: u16 = 1000;
const SECONDS_PER_DAY: i64 = 86_400;

#[program]
pub mod tailquest_scores {
    use super::*;

    /// Creates or updates a player's on-chain TailQuest profile PDA,
    /// recording their score, cumulative XP points, and daily streak using Solana Clock.
    pub fn record_score(
        ctx: Context<RecordScore>,
        nickname: String,
        score: u16,
        difficulty: u8,
    ) -> Result<()> {
        require!(score <= MAX_SCORE, TailQuestError::ScoreOutOfRange);
        require!(
            !nickname.trim().is_empty() && nickname.len() <= MAX_NICKNAME_LEN,
            TailQuestError::InvalidNickname
        );
        require!(difficulty <= 2, TailQuestError::InvalidDifficulty);

        let profile = &mut ctx.accounts.profile;
        let clock = Clock::get()?;
        let current_day = clock.unix_timestamp / SECONDS_PER_DAY;

        if profile.games_played == 0 {
            profile.authority = ctx.accounts.authority.key();
            profile.streak = 1;
            profile.last_day_epoch = current_day;
            profile.bump = ctx.bumps.profile;
        } else if current_day == profile.last_day_epoch + 1 {
            profile.streak = profile.streak.saturating_add(1);
            profile.last_day_epoch = current_day;
        } else if current_day > profile.last_day_epoch + 1 {
            profile.streak = 1;
            profile.last_day_epoch = current_day;
        }

        profile.nickname = nickname.trim().to_string();
        if score > profile.best_score {
            profile.best_score = score;
        }
        profile.total_points = profile.total_points.saturating_add(score as u64);
        profile.games_played = profile.games_played.saturating_add(1);
        profile.difficulty = difficulty;

        emit!(ScoreRecorded {
            authority: profile.authority,
            nickname: profile.nickname.clone(),
            score,
            total_points: profile.total_points,
            streak: profile.streak,
            difficulty,
            day_epoch: current_day,
        });

        Ok(())
    }
}

#[derive(Accounts)]
pub struct RecordScore<'info> {
    #[account(
        init_if_needed,
        payer = authority,
        space = 8 + PlayerProfile::INIT_SPACE,
        seeds = [b"profile", authority.key().as_ref()],
        bump
    )]
    pub profile: Account<'info, PlayerProfile>,

    #[account(mut)]
    pub authority: Signer<'info>,

    pub system_program: Program<'info, System>,
}

#[account]
#[derive(InitSpace)]
pub struct PlayerProfile {
    pub authority: Pubkey,
    #[max_len(24)]
    pub nickname: String,
    pub best_score: u16,
    pub total_points: u64,
    pub games_played: u32,
    pub streak: u16,
    pub last_day_epoch: i64,
    pub difficulty: u8,
    pub bump: u8,
}

#[event]
pub struct ScoreRecorded {
    pub authority: Pubkey,
    pub nickname: String,
    pub score: u16,
    pub total_points: u64,
    pub streak: u16,
    pub difficulty: u8,
    pub day_epoch: i64,
}

#[error_code]
pub enum TailQuestError {
    #[msg("Score must be between 0 and 1000.")]
    ScoreOutOfRange,
    #[msg("Nickname must be 1 to 24 characters.")]
    InvalidNickname,
    #[msg("Difficulty must be 0 (beginner), 1 (intermediate), or 2 (advanced).")]
    InvalidDifficulty,
}
