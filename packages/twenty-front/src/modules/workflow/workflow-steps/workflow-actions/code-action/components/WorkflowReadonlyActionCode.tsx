import { useGetLogicFunctionSourceCode } from '@/logic-functions/hooks/useGetLogicFunctionSourceCode';
import { useGetOneLogicFunction } from '@/logic-functions/hooks/useGetOneLogicFunction';
import { type WorkflowCodeAction } from '@/workflow/types/Workflow';

import { WorkflowStepBody } from '@/workflow/workflow-steps/components/WorkflowStepBody';
import { WorkflowEditActionCodeFields } from '@/workflow/workflow-steps/workflow-actions/code-action/components/WorkflowEditActionCodeFields';
import { getWrongExportedFunctionMarkers } from '@/workflow/workflow-steps/workflow-actions/code-action/utils/getWrongExportedFunctionMarkers';
import { styled } from '@linaria/react';
import { CodeEditor } from 'twenty-ui/input';

const StyledCodeEditorContainer = styled.div`
  display: flex;
  flex-direction: column;
`;

type WorkflowReadonlyActionCodeProps = {
  action: WorkflowCodeAction;
};

export const WorkflowReadonlyActionCode = ({
  action,
}: WorkflowReadonlyActionCodeProps) => {
  const logicFunctionId = action.settings.input.logicFunctionId;

  const { logicFunction } = useGetOneLogicFunction({
    id: logicFunctionId,
  });

  const { sourceHandlerCode, loading } = useGetLogicFunctionSourceCode({
    logicFunctionId,
  });

  if (loading) {
    return null;
  }

  return (
    <>
      <WorkflowStepBody>
        <WorkflowEditActionCodeFields
          functionInput={action.settings.input.logicFunctionInput}
          inputSchema={
            logicFunction?.workflowActionTriggerSettings?.inputSchema
          }
          readonly
        />
        <StyledCodeEditorContainer>
          <CodeEditor
            height={343}
            value={sourceHandlerCode ?? undefined}
            language="typescript"
            setMarkers={getWrongExportedFunctionMarkers}
            options={{
              readOnly: true,
              domReadOnly: true,
            }}
          />
        </StyledCodeEditorContainer>
      </WorkflowStepBody>
    </>
  );
};
