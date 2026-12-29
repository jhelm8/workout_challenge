import React, {useEffect, useState} from "react";
import {
    useAddCompetitionMutation,
    useDeleteCompetitionMutation,
    useUpdateCompetitionMutation
} from "../utils/reducers/competitionsSlice";
import {useNavigate} from "react-router";
import {ChangeOwnerButton, DeleteButton, Modal, SaveButton, SingleForm} from "./basicComponents";
import WeeklyScheduleFields from "./weeklyScheduleFields";
import {challengeWeeks, goalsToInput, goalsToApi} from "../utils/weeklyGoals";
import {useDispatch} from "react-redux";
import {statsApi} from "../utils/reducers/statsSlice";
import {feedApi} from "../utils/reducers/feedSlice";


const fields = {

    "name": {
        "type": "text",
        "required": true,
        "read_only": false,
        "label": "Competition Name",
        "width": "max-sm:w-full w-1/2",
        "autoFocus": true,
    },

    "start_date": {
        "type": "date",
        "required": true,
        "read_only": false,
        "label": "Start Date",
        "width": "max-sm:w-1/2 w-1/4",
    },

    "end_date": {
        "type": "date",
        "required": true,
        "read_only": false,
        "label": "End Date",
        "width": "max-sm:w-1/2 w-1/4",
    },

    "has_teams": {
        "type": "checkbox",
        "required": false,
        "read_only": false,
        "label": "Users can compete in teams",
    },

    "organizer_assigns_teams": {
        "type": "checkbox",
        "required": false,
        "read_only": false,
        "label": "Only organizer can assign teams",
    },

}


export default function CompetitionForm({competition, setModalState, setShowTransferCompetitionModal}) {
    const navigate = useNavigate();
    const dispatch = useDispatch();
    const [convertToWeekly, setConvertToWeekly] = useState(false);
    const isWeekly = competition === undefined || competition.weekly_goals_enabled || convertToWeekly;
    const [weeklyGoals, setWeeklyGoals] = useState(() => competition?.weekly_goals?.length
        ? goalsToInput(competition.weekly_goals)
        : [{activity: "foot", target: "5", reward_points: "100", alternatives: []}]);
    const [weeklySchedule, setWeeklySchedule] = useState(() => {
        const saved = Object.fromEntries((competition?.weekly_schedule ?? []).map(week => [week.week_start, goalsToInput(week.goals)]));
        if (competition?.weekly_goals?.length) {
            challengeWeeks(competition.start_date, competition.end_date).slice(1).forEach(week => {
                if (!saved[week.key]) saved[week.key] = goalsToInput(competition.weekly_goals);
            });
        }
        return saved;
    });

    const [values, setValues] = useState({});
    const [fieldErrors, setFieldErrors] = useState({});
    const [formError, setFormError] = useState('');

    const [updateEntry, {
        data: updateData,
        error: updateError,
        isLoading: updateIsLoading,
        isSuccess: updateIsSuccess
    }] = useUpdateCompetitionMutation();
    const [createEntry, {
        data: createData,
        error: createError,
        isLoading: createIsLoading,
        isSuccess: createIsSuccess
    }] = useAddCompetitionMutation();
    const [deleteEntry, {
        error: deleteError,
        isLoading: deleteIsLoading,
        isSuccess: deleteIsSuccess
    }] = useDeleteCompetitionMutation();

    // Overall form error message
    useEffect(() => {
        if (updateError !== undefined) {
            setFormError('Update Error (' + updateError?.status?.toLocaleString() + ' ' + updateError?.originalStatus?.toLocaleString() + '): ' + updateError?.message);
        } else if (createError !== undefined) {
            setFormError('Create Error (' + createError?.status?.toLocaleString() + ' ' + createError?.originalStatus?.toLocaleString()  + '): ' + createError?.message);
        } else if (deleteError !== undefined) {
            setFormError('Delete Error (' + deleteError?.status?.toLocaleString() + ' ' + deleteError?.originalStatus?.toLocaleString()  + '): ' + deleteError?.message);
        }
    }, [updateError, createError, deleteError])

    // load current form values
    useEffect(() => {
        if (competition !== undefined) {
            setValues(competition);
        }
    }, [])
    
    // conditionally show/hide organizer_assigns_teams 
    const finalFields = {...fields};
    if (isWeekly) {
        delete finalFields.has_teams;
        delete finalFields.organizer_assigns_teams;
    }
    if (!values.has_teams) {
        delete finalFields.organizer_assigns_teams;
    }

    // form action button left
    async function handleDiscard() {
        if (competition !== undefined) {
            // delete competition
            try {
                const confirmation = window.confirm('You are deleting this competition. This is irreversible. Are you sure?');
                if (confirmation) {
                    const result = await deleteEntry(values.id).unwrap();
                    console.log('Delete Competition success:', result);
                    setModalState(false);
                    document.body.classList.remove('body-no-scroll');
                    navigate('/dashboard/');
                }
            } catch (err) {
                console.error('Delete Competition failed', err);
            }
        } else {
            // discard competition
            setValues({});
            setModalState(false);
            document.body.classList.remove('body-no-scroll');
        }
    }

    // form action button right
    async function handleSubmit() {
        setFormError('');
        if (!values.name?.trim() || !values.start_date || !values.end_date || values.end_date < values.start_date) {
            setFormError('Enter a name and valid start and end dates.');
            return;
        }
        const weeks = challengeWeeks(values.start_date, values.end_date);
        const weekKeys = new Set(weeks.map(week => week.key));
        const scheduledWeeks = weeks.filter((week, index) => index > 0 || weeklySchedule[week.key])
            .map(week => [week.key, weeklySchedule[week.key] ?? weeklyGoals]);
        const removedWeeks = Object.keys(weeklySchedule).filter(key => !weekKeys.has(key)).length;
        const allGoals = [...weeklyGoals, ...scheduledWeeks.flatMap(([, goals]) => goals)];
        if (isWeekly && allGoals.some(goal => [goal, ...(goal.alternatives ?? [])].some(option =>
            !Number.isFinite(Number(option.target)) || Number(option.target) <= 0) ||
            !Number.isInteger(Number(goal.reward_points)) || Number(goal.reward_points) < 1 || Number(goal.reward_points) > 1000000)) {
            setFormError('Enter a positive target and a whole number of points for each goal.');
            return;
        }
        const payload = {...values};
        delete payload.weekly_goals;
        delete payload.weekly_schedule;
        if (isWeekly) {
            payload.weekly_goals = goalsToApi(weeklyGoals);
            payload.weekly_schedule = scheduledWeeks.map(([week_start, goals]) => ({week_start, goals: goalsToApi(goals)}));
            payload.has_teams = false;
            payload.organizer_assigns_teams = false;
            payload.weekly_goals_enabled = true;
        }
        if (isWeekly && removedWeeks > 0 && !window.confirm("The new dates exclude custom weeks. Remove those weeks' goals when saving?")) return;
        if (convertToWeekly && !window.confirm("Switch this challenge to individual weekly scoring? Existing scores will be recalculated from workouts and teams will be hidden. This switch cannot be undone in the app.")) {
            return;
        }
        if (competition !== undefined) {
            // update competition
            try {
                const result = await updateEntry(payload).unwrap();
                dispatch(statsApi.util.invalidateTags([{type: 'Stats', id: competition.id}]));
                dispatch(feedApi.util.invalidateTags([{type: 'Feed', id: competition.id}]));
                console.log('Update Competition success:', result);
                setModalState(false);
                document.body.classList.remove('body-no-scroll');
                window.alert('Competition saved.');
            } catch (err) {
                console.error('Update Competition failed', err);
                setFieldErrors(err.data);
                setFormError(JSON.stringify(err.data || 'Could not save competition.'));
            }
        } else {
            // create competition
            try {
                const result = await createEntry(payload).unwrap();
                console.log('Create Competition success:', result);
                setModalState(false);
                document.body.classList.remove('body-no-scroll');
                navigate(`/competition/${result.id}`);
            } catch (err) {
                console.error('Create Competition failed', err);
                setFieldErrors(err.data);
                setFormError(JSON.stringify(err.data || 'Could not create competition.'));
            }
        }
    }

    return (
        <Modal title="Competition" landscape={true} setShowModal={setModalState} isLoading={updateIsLoading || createIsLoading || deleteIsLoading}>
            <SingleForm fields={finalFields} values={values} setValues={setValues} errors={fieldErrors}/>
            {competition && !competition.weekly_goals_enabled && <label className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={convertToWeekly} onChange={e => setConvertToWeekly(e.target.checked)}/>
                Switch to individual weekly goals
            </label>}
            {isWeekly && <>
                <p className="text-sm text-gray-500">Individual competition. Editing a week's goals recalculates that week's points.</p>
                <WeeklyScheduleFields start={values.start_date} end={values.end_date}
                    goals={weeklyGoals} setGoals={setWeeklyGoals} schedule={weeklySchedule} setSchedule={setWeeklySchedule}/>
            </>}
            <div className="text-center text-red-500 text-xs italic">{formError}</div>
            <div className="relative flex justify-between items-center">
                <DeleteButton onClick={handleDiscard} label={(competition !== undefined) ? "Delete" : "Discard"} highlighted={false} larger={true} />
                {(competition !== undefined) && <ChangeOwnerButton onClick={() => {setModalState(false); setShowTransferCompetitionModal(true);}} label={"Transfer Ownership"} highlighted={false} larger={true} />}
                <SaveButton onClick={handleSubmit} label={(competition !== undefined) ? "Update" : "Create"} highlighted={true} larger={true} />
            </div>
        </Modal>
    )
}
